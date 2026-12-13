// =====================================================================
// backend.ts · Todo el backend de VendeMás escrito como código
// ---------------------------------------------------------------------
// Esto es "infraestructura como código" (Clase 8): en vez de crear todo
// con clics en la consola, lo describimos aquí y Amplify Gen 2 lo crea
// igual cada vez. Se divide en bloques ("stacks"):
//   0. Login:      Amazon Cognito con 2 roles (administradores y colaboradores)
//   1. Datos:      usa el bucket S3 y las tablas de Athena que YA creó el equipo
//                  + crea el grupo de trabajo de Athena y la tabla DynamoDB
//   2. Permisos:   cada Lambda recibe SOLO los permisos que necesita
//   3. API:        API Gateway con las rutas de docs/contrato.md, protegidas con Cognito
//   4. Alarmas:    CloudWatch avisa por correo (SNS) si algo falla o si se abusa de la IA
//   4b. Tareas:    EventBridge prepara cada madrugada los datos del día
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
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import * as sns from "aws-cdk-lib/aws-sns";
import * as subs from "aws-cdk-lib/aws-sns-subscriptions";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";

import { accionesDeHoy } from "./functions/acciones-de-hoy/resource";
import { adn } from "./functions/adn/resource";
import { analizarChat } from "./functions/analizar-chat/resource";
import { marcarHecha } from "./functions/marcar-hecha/resource";
import { demoEntrar } from "./functions/demo-entrar/resource";
import { equipo } from "./functions/equipo/resource";
import { demoResumen } from "./functions/demo-resumen/resource";
import { solicitudes } from "./functions/solicitudes/resource";
import { asistente } from "./functions/asistente/resource";
import { subirVentas } from "./functions/subir-ventas/resource";
import { reportes } from "./functions/reportes/resource";
import { auth } from "./auth/resource";

// Todo lo que se despliega debe estar aquí: lo que falte, no se crea.
const backend = defineBackend({
  auth, accionesDeHoy, adn, analizarChat, marcarHecha, demoEntrar, equipo, demoResumen, solicitudes, asistente, subirVentas, reportes,
});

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
// 0. LOGIN (Cognito, definido en amplify/auth/resource.ts)
// =====================================================================
const { cfnUserPool, cfnUserPoolClient, cfnIdentityPool } = backend.auth.resources.cfnResources;

// 0.1 Sin registro público: solo el administrador crea usuarios
cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };

// 0.2 Formas de iniciar sesión permitidas:
//     - USER_PASSWORD_AUTH: el formulario de login del frontend (correo + contraseña)
//     - ADMIN_USER_PASSWORD_AUTH: la Lambda demo-entrar (botones "Probar como…")
//     - REFRESH_TOKEN_AUTH: renovar la sesión sin volver a escribir la contraseña
cfnUserPoolClient.explicitAuthFlows = [
  "ALLOW_USER_PASSWORD_AUTH",
  "ALLOW_ADMIN_USER_PASSWORD_AUTH",
  "ALLOW_USER_SRP_AUTH",
  "ALLOW_REFRESH_TOKEN_AUTH",
];

// 0.3 Sin acceso de "invitados" anónimos a AWS
cfnIdentityPool.allowUnauthenticatedIdentities = false;

const userPool = backend.auth.resources.userPool;
const userPoolClient = backend.auth.resources.userPoolClient;

// Dónde se guardan las contraseñas de las cuentas demo (las crea scripts/crear-usuarios-demo.mjs)
const PARAMETROS_DEMO = ["/vendemas/demo/administrador", "/vendemas/demo/colaborador"];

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
  timeToLiveAttribute: "expira", // cada marca se borra sola a los 2 días
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.4 DynamoDB: caché de las acciones del día (se calculan 1 vez al día y no en cada visita).
//     "expira" es un TTL: DynamoDB borra sola cada fila vieja, gratis.
const tablaCache = new dynamodb.Table(pilaDatos, "TablaCache", {
  partitionKey: { name: "clave", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expira",
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.5 DynamoDB: solicitudes de negocios que quieren VendeMás (formulario del inicio)
const tablaSolicitudes = new dynamodb.Table(pilaDatos, "TablaSolicitudes", {
  partitionKey: { name: "id", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expira",
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.6 DynamoDB: datos del negocio (horario, domicilio, pagos, tono…) que usa el asistente
const tablaConfig = new dynamodb.Table(pilaDatos, "TablaConfig", {
  partitionKey: { name: "clave", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.7 DynamoDB: historial del asistente (sin el texto del cliente). Se borra solo a los 7 días.
const tablaHistorial = new dynamodb.Table(pilaDatos, "TablaHistorialAsistente", {
  partitionKey: { name: "id", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expira",
  removalPolicy: RemovalPolicy.DESTROY,
});

// =====================================================================
// 2. PERMISOS MÍNIMOS para cada Lambda (Clase 2: mínimo privilegio)
// =====================================================================
const lambdaAcciones = backend.accionesDeHoy.resources.lambda;
const lambdaAdn = backend.adn.resources.lambda;
const lambdaChat = backend.analizarChat.resources.lambda;
const lambdaHecha = backend.marcarHecha.resources.lambda;
const lambdaDemo = backend.demoEntrar.resources.lambda;
const lambdaEquipo = backend.equipo.resources.lambda;
const lambdaResumen = backend.demoResumen.resources.lambda;
const lambdaSolicitudes = backend.solicitudes.resources.lambda;
const lambdaAsistente = backend.asistente.resources.lambda;
const lambdaSubir = backend.subirVentas.resources.lambda;
const lambdaReportes = backend.reportes.resources.lambda;

// 2.1 Variables de entorno: así el código no escribe nombres "a mano"
for (const fn of [backend.accionesDeHoy, backend.marcarHecha]) {
  fn.addEnvironment("TABLA_HECHAS", tablaHechas.tableName);
}
for (const fn of [backend.accionesDeHoy, backend.demoResumen, backend.reportes, backend.adn]) {
  fn.addEnvironment("TABLA_CACHE", tablaCache.tableName);
}
// Nombres que usa el código de Harold (backend/funciones/acciones-de-hoy/athena.mjs)
for (const fn of [backend.accionesDeHoy, backend.adn, backend.asistente, backend.reportes]) {
  fn.addEnvironment("ATHENA_DATABASE", BASE_DATOS);
  fn.addEnvironment("ATHENA_WORKGROUP", GRUPO_ATHENA);   // si falta, usaría "primary" (sin permiso)
  fn.addEnvironment("ATHENA_MAX_WAIT_MS", "25000");      // 25 s: antes del corte de 30 s de API Gateway
}
// Nombres que usa el código de Harold (backend/funciones/acciones-de-hoy/bedrock.mjs).
// Salen de MODELOS_IA, la misma lista del permiso de IAM: así nunca se desincronizan.
for (const fn of [backend.accionesDeHoy, backend.analizarChat, backend.asistente]) {
  fn.addEnvironment("BEDROCK_MODEL", MODELOS_IA[0]);
  fn.addEnvironment("BEDROCK_FALLBACK_MODEL", MODELOS_IA[1]);
}
// Las Lambdas que hablan con Cognito necesitan saber cuál es el "user pool"
for (const fn of [backend.demoEntrar, backend.equipo]) {
  fn.addEnvironment("USER_POOL_ID", userPool.userPoolId);
}
backend.demoEntrar.addEnvironment("CLIENT_ID", userPoolClient.userPoolClientId);

// 2.2 DynamoDB: una Lambda solo lee y la otra solo escribe
tablaHechas.grantReadData(lambdaAcciones);
tablaHechas.grantWriteData(lambdaHecha);
// Caché: acciones-de-hoy lee y escribe; el inicio público (demo-resumen) SOLO lee
tablaCache.grantReadWriteData(lambdaAcciones);
tablaCache.grantReadData(lambdaResumen);
tablaCache.grantReadWriteData(lambdaReportes);
tablaCache.grantReadWriteData(lambdaAdn); // el ADN en vivo también se guarda 1 día

// 2.2b Subir ventas: SOLO puede ESCRIBIR archivos nuevos "subida-*" en la carpeta de la tabla ventas.
//      No puede leer, borrar ni tocar los datos originales.
bucket.grantPut(lambdaSubir, "vendemas/ventas/subida-*");
bucket.grantPut(lambdaSubir, "vendemas/demo-subidas/*"); // modo demo: carpeta que Athena NO lee
backend.subirVentas.addEnvironment("BUCKET_DATOS", BUCKET_DATOS);
// Solicitudes: la misma Lambda guarda (POST pública) y lista (GET de administrador)
tablaSolicitudes.grantReadWriteData(lambdaSolicitudes);
backend.solicitudes.addEnvironment("TABLA_SOLICITUDES", tablaSolicitudes.tableName);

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
for (const fn of [lambdaAcciones, lambdaAdn, lambdaAsistente, lambdaReportes]) {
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
lambdaAsistente.addToRolePolicy(permisoIA);

// 2.4b Asistente: leer/guardar los datos del negocio y escribir/leer su historial
tablaConfig.grantReadWriteData(lambdaAsistente);
tablaHistorial.grantReadWriteData(lambdaAsistente);
backend.asistente.addEnvironment("TABLA_CONFIG", tablaConfig.tableName);
backend.asistente.addEnvironment("TABLA_HISTORIAL", tablaHistorial.tableName);
// Conexión con WhatsApp Business (Meta): solo si se pasan al desplegar. Nunca van en el código.
for (const nombre of ["WHATSAPP_VERIFY_TOKEN", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET"]) {
  if (process.env[nombre]) backend.asistente.addEnvironment(nombre, process.env[nombre]!);
}

// 2.5 Cuentas demo: leer SOLO sus 2 contraseñas en SSM e iniciar sesión en NUESTRO user pool
lambdaDemo.addToRolePolicy(new iam.PolicyStatement({
  actions: ["ssm:GetParameter"],
  resources: PARAMETROS_DEMO.map((nombre) => `arn:aws:ssm:${region}:${cuenta}:parameter${nombre}`),
}));
lambdaDemo.addToRolePolicy(new iam.PolicyStatement({
  actions: ["cognito-idp:AdminInitiateAuth"],
  resources: [userPool.userPoolArn],
}));

// 2.6 Equipo: solo LEER quién está en cada grupo (no puede crear ni borrar usuarios)
lambdaEquipo.addToRolePolicy(new iam.PolicyStatement({
  actions: ["cognito-idp:ListUsersInGroup"],
  resources: [userPool.userPoolArn],
}));

// =====================================================================
// 3. API: API Gateway (HTTP API) con las 4 rutas del contrato (Clase 4)
// =====================================================================
const pilaApi = backend.createStack("vendemas-api");

const api = new apigwv2.HttpApi(pilaApi, "ApiVendeMas", {
  apiName: "vendemas-api",
  corsPreflight: {
    // TODO (T6): cambiar "*" por la URL pública de Amplify cuando exista
    allowOrigins: ["*"],
    allowMethods: [apigwv2.CorsHttpMethod.GET, apigwv2.CorsHttpMethod.POST, apigwv2.CorsHttpMethod.PUT],
    allowHeaders: ["content-type", "authorization"], // authorization = el token de Cognito
  },
});

// El "portero" de la API: solo deja pasar peticiones con un token válido de NUESTRO Cognito.
// Si el token falta o está vencido, API Gateway responde 401 sin despertar la Lambda (no cuesta).
const autorizador = new HttpUserPoolAuthorizer("AutorizadorCognito", userPool, {
  userPoolClients: [userPoolClient],
});

// Agrega una ruta. Por defecto es PRIVADA (pide login); publica = true solo para la demo.
const ruta = (path: string, metodo: apigwv2.HttpMethod, id: string, fn: typeof lambdaAcciones, publica = false) =>
  api.addRoutes({
    path,
    methods: [metodo],
    integration: new HttpLambdaIntegration(id, fn),
    authorizer: publica ? undefined : autorizador,
  });

// Rutas privadas (cualquier usuario con sesión)
ruta("/acciones", apigwv2.HttpMethod.GET, "RutaAcciones", lambdaAcciones);
ruta("/adn", apigwv2.HttpMethod.GET, "RutaAdn", lambdaAdn);
ruta("/analizar-chat", apigwv2.HttpMethod.POST, "RutaAnalizarChat", lambdaChat);
ruta("/acciones/{id}/hecha", apigwv2.HttpMethod.POST, "RutaMarcarHecha", lambdaHecha);
// Rutas privadas de administrador (la Lambda revisa el rol y responde 403 al colaborador)
ruta("/equipo", apigwv2.HttpMethod.GET, "RutaEquipo", lambdaEquipo);
ruta("/solicitudes", apigwv2.HttpMethod.GET, "RutaSolicitudesListar", lambdaSolicitudes);
ruta("/asistente/responder", apigwv2.HttpMethod.POST, "RutaAsistenteResponder", lambdaAsistente);
ruta("/asistente/estadisticas", apigwv2.HttpMethod.GET, "RutaAsistenteEstadisticas", lambdaAsistente);
ruta("/negocio", apigwv2.HttpMethod.GET, "RutaNegocioLeer", lambdaAsistente);
ruta("/negocio", apigwv2.HttpMethod.PUT, "RutaNegocioGuardar", lambdaAsistente); // la Lambda exige administrador
ruta("/clientes", apigwv2.HttpMethod.GET, "RutaClientes", lambdaReportes);
ruta("/reportes/ventas", apigwv2.HttpMethod.GET, "RutaReporteVentas", lambdaReportes);
ruta("/subir-ventas", apigwv2.HttpMethod.POST, "RutaSubirVentas", lambdaSubir); // la Lambda exige administrador
// Rutas públicas
ruta("/demo/entrar", apigwv2.HttpMethod.POST, "RutaDemoEntrar", lambdaDemo, true);
ruta("/demo/resumen", apigwv2.HttpMethod.GET, "RutaDemoResumen", lambdaResumen, true);
ruta("/solicitudes", apigwv2.HttpMethod.POST, "RutaSolicitudesCrear", lambdaSolicitudes, true);
// Webhook de WhatsApp Business: Meta no usa nuestro login, así que se protege con su firma
ruta("/webhook/whatsapp", apigwv2.HttpMethod.GET, "RutaWebhookVerificar", lambdaAsistente, true);
ruta("/webhook/whatsapp", apigwv2.HttpMethod.POST, "RutaWebhookMensajes", lambdaAsistente, true);

// Límite de peticiones: la demo es pública, así nadie puede abusar (ni gastar la IA)
const etapa = api.defaultStage!.node.defaultChild as apigwv2.CfnStage;
etapa.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };
// Límites más estrictos en lo que usa la IA o es público (cuidan el presupuesto ante un abuso)
// (routeSettings va directo a CloudFormation, por eso los nombres van con mayúscula inicial)
etapa.routeSettings = {
  "POST /asistente/responder": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /analizar-chat": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /demo/entrar": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /solicitudes": { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 3 },
};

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

const funciones = {
  "acciones-de-hoy": lambdaAcciones, adn: lambdaAdn, "analizar-chat": lambdaChat,
  "marcar-hecha": lambdaHecha, "demo-entrar": lambdaDemo, equipo: lambdaEquipo,
  "demo-resumen": lambdaResumen, solicitudes: lambdaSolicitudes, asistente: lambdaAsistente,
  "subir-ventas": lambdaSubir, reportes: lambdaReportes,
};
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

// Alarmas de USO de la IA: si alguien abusa del asistente o del análisis de chats, nos enteramos (cuesta plata)
for (const [nombre, fn] of [["asistente", lambdaAsistente], ["analizar-chat", lambdaChat]] as const) {
  new cloudwatch.Alarm(pilaAlarmas, `Alarma-uso-${nombre}`, {
    alarmName: `vendemas-${nombre}-uso-alto`,
    alarmDescription: `La IA de ${nombre} se usó más de 300 veces en 5 minutos (posible abuso)`,
    metric: fn.metricInvocations({ period: Duration.minutes(5), statistic: "Sum" }),
    threshold: 300,
    evaluationPeriods: 1,
    treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(new SnsAction(temaAlertas));
}

// =====================================================================
// 4b. TAREA DE CADA MADRUGADA (Amazon EventBridge)
// =====================================================================
// A las 5:00 a. m. de Colombia (10:00 UTC) EventBridge despierta 3 Lambdas con { precalentar: true }:
// calculan las acciones, el ADN y los reportes del día y los dejan en la caché.
// Así el primer visitante del día no espera los ~10 s de Athena + IA.
const pilaTareas = backend.createStack("vendemas-tareas");
new events.Rule(pilaTareas, "PrecalentarCadaManana", {
  ruleName: "vendemas-precalentar-cada-manana",
  description: "Calcula las acciones, el ADN y los reportes del día antes de que abra la tienda",
  schedule: events.Schedule.cron({ minute: "0", hour: "10" }),
  targets: [lambdaAcciones, lambdaAdn, lambdaReportes].map((fn) =>
    new targets.LambdaFunction(fn, { event: events.RuleTargetInput.fromObject({ precalentar: true }) })),
});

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
