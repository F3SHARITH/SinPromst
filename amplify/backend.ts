// =====================================================================
// backend.ts · Todo el backend de VendeMás escrito como código
// ---------------------------------------------------------------------
// Esto es "infraestructura como código" (Clase 8): en vez de crear todo
// con clics en la consola, lo describimos aquí y Amplify Gen 2 lo crea
// igual cada vez. Se divide en 4 bloques ("stacks"):
//   1. Datos:      usa el bucket S3 y las tablas de Athena que YA creó el equipo
//                  + crea el grupo de trabajo de Athena y la tabla DynamoDB
//   2. Permisos:   cada Lambda recibe SOLO los permisos que necesita
//   3. API:        API Gateway con las 4 rutas de docs/contrato.md
//   4. Alarmas:    CloudWatch avisa por correo (SNS) si algo falla
// Región: us-east-2 (Ohio).
// =====================================================================

import { defineBackend } from "@aws-amplify/backend";
import { Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as athena from "aws-cdk-lib/aws-athena";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import * as sns from "aws-cdk-lib/aws-sns";
import * as subs from "aws-cdk-lib/aws-sns-subscriptions";

import { accionesDeHoy } from "./functions/acciones-de-hoy/resource";
import { adn } from "./functions/adn/resource";
import { analizarChat } from "./functions/analizar-chat/resource";
import { marcarHecha } from "./functions/marcar-hecha/resource";

// Todas las Lambdas deben estar aquí: la que falte, no se despliega.
const backend = defineBackend({ accionesDeHoy, adn, analizarChat, marcarHecha });

const BASE_DATOS = "vendemas";
const GRUPO_ATHENA = "vendemas";
const MODELOS_IA = ["openai.gpt-oss-120b", "google.gemma-3-27b-it"]; // principal y respaldo

// Bucket y tablas que el equipo ya creó a mano en la consola (12 dic):
//   s3://<BUCKET_DATOS>/vendemas/ventas/      -> tabla vendemas.ventas
//   s3://<BUCKET_DATOS>/vendemas/clientes/    -> tabla vendemas.clientes
//   s3://<BUCKET_DATOS>/vendemas/productos/   -> tabla vendemas.productos
//   s3://<BUCKET_DATOS>/vendemas/chats/       -> tabla vendemas.chats
//   s3://<BUCKET_DATOS>/athena-results/       -> respuestas de Athena
// Aquí NO se vuelven a crear (chocarían): solo se usan.
const BUCKET_DATOS = "vendemas-datos-279837165025-20261212";

// =====================================================================
// 1. DATOS
// =====================================================================
const pilaDatos = backend.createStack("vendemas-datos");
const region = Stack.of(pilaDatos).region;
const cuenta = Stack.of(pilaDatos).account;

// 1.1 El bucket S3 que ya existe (fromBucketName = "usar uno existente", no crearlo)
const bucket = s3.Bucket.fromBucketName(pilaDatos, "BucketDatos", BUCKET_DATOS);

// 1.2 Grupo de trabajo de Athena con LÍMITE de datos por consulta (control de costos).
//     Guarda las respuestas en la misma carpeta athena-results/ que ya usa el equipo.
new athena.CfnWorkGroup(pilaDatos, "GrupoAthena", {
  name: GRUPO_ATHENA,
  recursiveDeleteOption: true,
  workGroupConfiguration: {
    enforceWorkGroupConfiguration: true,
    bytesScannedCutoffPerQuery: 100 * 1024 * 1024, // máximo 100 MB por consulta
    resultConfiguration: { outputLocation: `s3://${BUCKET_DATOS}/athena-results/` },
  },
});

// 1.3 DynamoDB: qué acciones ya marcó la tienda como hechas (persistencia, Clase 8)
const tablaHechas = new dynamodb.Table(pilaDatos, "TablaAccionesHechas", {
  partitionKey: { name: "id", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST, // se paga solo por uso
  removalPolicy: RemovalPolicy.DESTROY,
});

// =====================================================================
// 2. PERMISOS MÍNIMOS para cada Lambda (Clase 2: mínimo privilegio)
// =====================================================================
const lambdaAcciones = backend.accionesDeHoy.resources.lambda;
const lambdaAdn = backend.adn.resources.lambda;
const lambdaChat = backend.analizarChat.resources.lambda;
const lambdaHecha = backend.marcarHecha.resources.lambda;

// 2.1 Variables de entorno: así el código no escribe nombres "a mano"
for (const fn of [backend.accionesDeHoy, backend.marcarHecha]) {
  fn.addEnvironment("TABLA_HECHAS", tablaHechas.tableName);
}
// Nombres que usa el código de Harold (backend/funciones/acciones-de-hoy/athena.mjs)
for (const fn of [backend.accionesDeHoy, backend.adn]) {
  fn.addEnvironment("ATHENA_DATABASE", BASE_DATOS);
  fn.addEnvironment("ATHENA_WORKGROUP", GRUPO_ATHENA);   // si falta, usaría "primary" (sin permiso)
  fn.addEnvironment("ATHENA_MAX_WAIT_MS", "25000");      // 25 s: antes del corte de 30 s de API Gateway
}
for (const fn of [backend.accionesDeHoy, backend.analizarChat]) {
  fn.addEnvironment("IA_REGION", region);
  fn.addEnvironment("IA_MODELO", MODELOS_IA[0]);
  fn.addEnvironment("IA_MODELO_RESPALDO", MODELOS_IA[1]);
}

// 2.2 DynamoDB: una Lambda solo lee y la otra solo escribe
tablaHechas.grantReadData(lambdaAcciones);
tablaHechas.grantWriteData(lambdaHecha);

// 2.3 Athena: consultar SOLO nuestra base y nuestro grupo de trabajo
const permisoAthena = new iam.PolicyStatement({
  actions: ["athena:StartQueryExecution", "athena:GetQueryExecution", "athena:GetQueryResults", "athena:StopQueryExecution", "athena:GetWorkGroup"],
  resources: [`arn:aws:athena:${region}:${cuenta}:workgroup/${GRUPO_ATHENA}`],
});
const permisoCatalogo = new iam.PolicyStatement({
  actions: ["glue:GetDatabase", "glue:GetTable", "glue:GetTables", "glue:GetPartitions"],
  resources: [
    `arn:aws:glue:${region}:${cuenta}:catalog`,
    `arn:aws:glue:${region}:${cuenta}:database/${BASE_DATOS}`,
    `arn:aws:glue:${region}:${cuenta}:table/${BASE_DATOS}/*`,
  ],
});
for (const fn of [lambdaAcciones, lambdaAdn]) {
  fn.addToRolePolicy(permisoAthena);
  fn.addToRolePolicy(permisoCatalogo);
  bucket.grantRead(fn, "vendemas/*");             // leer los datos de las 4 tablas
  bucket.grantReadWrite(fn, "athena-results/*");  // guardar las respuestas de Athena
}

// 2.4 Bedrock (endpoint bedrock-mantle): SOLO los 2 modelos que usamos
const permisoIA = new iam.PolicyStatement({
  actions: ["bedrock-mantle:CreateInference"],
  resources: ["*"],
  conditions: { StringEquals: { "bedrock-mantle:Model": MODELOS_IA } },
});
lambdaAcciones.addToRolePolicy(permisoIA);
lambdaChat.addToRolePolicy(permisoIA);

// =====================================================================
// 3. API: API Gateway (HTTP API) con las 4 rutas del contrato (Clase 4)
// =====================================================================
const pilaApi = backend.createStack("vendemas-api");

const api = new apigwv2.HttpApi(pilaApi, "ApiVendeMas", {
  apiName: "vendemas-api",
  corsPreflight: {
    // TODO (T6): cambiar "*" por la URL pública de Amplify cuando exista
    allowOrigins: ["*"],
    allowMethods: [apigwv2.CorsHttpMethod.GET, apigwv2.CorsHttpMethod.POST],
    allowHeaders: ["content-type"],
  },
});

const ruta = (path: string, metodo: apigwv2.HttpMethod, id: string, fn: typeof lambdaAcciones) =>
  api.addRoutes({ path, methods: [metodo], integration: new HttpLambdaIntegration(id, fn) });

ruta("/acciones", apigwv2.HttpMethod.GET, "RutaAcciones", lambdaAcciones);
ruta("/adn", apigwv2.HttpMethod.GET, "RutaAdn", lambdaAdn);
ruta("/analizar-chat", apigwv2.HttpMethod.POST, "RutaAnalizarChat", lambdaChat);
ruta("/acciones/{id}/hecha", apigwv2.HttpMethod.POST, "RutaMarcarHecha", lambdaHecha);

// Límite de peticiones: la demo es pública, así nadie puede abusar (ni gastar la IA)
const etapa = api.defaultStage!.node.defaultChild as apigwv2.CfnStage;
etapa.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };

// =====================================================================
// 4. ALARMAS: enterarnos ANTES que los usuarios (Clase 8)
// =====================================================================
const pilaAlarmas = backend.createStack("vendemas-alarmas");
const temaAlertas = new sns.Topic(pilaAlarmas, "TemaAlertas", { displayName: "Alertas VendeMás" });

// El correo NO se escribe en el código (el repositorio es público):
// se pasa al desplegar con la variable de entorno CORREO_ALERTAS.
if (process.env.CORREO_ALERTAS) {
  temaAlertas.addSubscription(new subs.EmailSubscription(process.env.CORREO_ALERTAS));
}

const funciones = { "acciones-de-hoy": lambdaAcciones, adn: lambdaAdn, "analizar-chat": lambdaChat, "marcar-hecha": lambdaHecha };
for (const [nombre, fn] of Object.entries(funciones)) {
  const alarma = new cloudwatch.Alarm(pilaAlarmas, `Alarma-${nombre}`, {
    alarmName: `vendemas-${nombre}-errores`,
    alarmDescription: `La Lambda ${nombre} tuvo errores en los últimos 5 minutos`,
    metric: fn.metricErrors({ period: Duration.minutes(5), statistic: "Sum" }),
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
  });
  alarma.addAlarmAction(new SnsAction(temaAlertas));
}

// Alarma de la API: errores 5xx (algo se rompió del lado del servidor)
const alarmaApi = new cloudwatch.Alarm(pilaAlarmas, "Alarma-api-5xx", {
  alarmName: "vendemas-api-errores-5xx",
  alarmDescription: "La API respondió errores 5xx en los últimos 5 minutos",
  metric: api.metricServerError({ period: Duration.minutes(5), statistic: "Sum" }),
  threshold: 3,
  evaluationPeriods: 1,
  treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
});
alarmaApi.addAlarmAction(new SnsAction(temaAlertas));

// =====================================================================
// 5. SALIDAS: datos que el frontend y el equipo necesitan
// (quedan en amplify_outputs.json, que NO se sube a GitHub)
// =====================================================================
backend.addOutput({
  custom: {
    api_url: api.apiEndpoint,
    region,
    athena_base_datos: BASE_DATOS,
    athena_grupo: GRUPO_ATHENA,
    bucket_datos: bucket.bucketName,
  },
});
