// =====================================================================
// backend.ts · Todo el backend de VendeMás escrito como código
// ---------------------------------------------------------------------
// Esto es "infraestructura como código" (Clase 8): en vez de crear todo
// con clics en la consola, lo describimos aquí y Amplify Gen 2 lo crea
// igual cada vez. Se divide en bloques ("stacks"):
//   0. Login:      Amazon Cognito con 3 roles (plataforma, administradores y colaboradores)
//   1. Datos:      usa el bucket S3 que YA creó el equipo + crea las tablas de Athena
//                  separadas por negocio, el grupo de trabajo de Athena y las tablas DynamoDB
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
import * as glue from "aws-cdk-lib/aws-glue";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as budgets from "aws-cdk-lib/aws-budgets";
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
import { caja } from "./functions/caja/resource";
import { cuenta as funcionCuenta } from "./functions/cuenta/resource"; // "cuenta" ya es la cuenta de AWS
import { integracion } from "./functions/integracion/resource";
import { pqr } from "./functions/pqr/resource";
import { auth } from "./auth/resource";

// Todo lo que se despliega debe estar aquí: lo que falte, no se crea.
const backend = defineBackend({
  auth, accionesDeHoy, adn, analizarChat, marcarHecha, demoEntrar, equipo, demoResumen, solicitudes, asistente, subirVentas, reportes,
  caja, cuenta: funcionCuenta, integracion, pqr,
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
// Desde la versión "cada negocio, sus datos" las Lambdas leen las tablas NUEVAS *_n
// (sección 1.10), en la carpeta vendemas-n/. Las de arriba quedan como respaldo.
const BUCKET_DATOS = "vendemas-datos-279837165025-20261212";

// =====================================================================
// 0. LOGIN (Cognito, definido en amplify/auth/resource.ts)
// =====================================================================
const { cfnUserPool, cfnUserPoolClient, cfnIdentityPool } = backend.auth.resources.cfnResources;

// 0.1 Registro propio permitido (SignUp + código al correo). Una cuenta nueva NO ve nada hasta
//     que POST /negocio/registrar le crea su negocio (si cumple los requisitos) o el Admin lo aprueba.
//     Se cambia SOLO ese campo (addPropertyOverride): asignar el objeto entero borraba la
//     plantilla del correo de invitación que define auth/resource.ts.
cfnUserPool.addPropertyOverride("AdminCreateUserConfig.AllowAdminCreateUserOnly", false);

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
const PARAMETROS_DEMO = ["/vendemas/demo/administrador", "/vendemas/demo/colaborador", "/vendemas/demo/plataforma"];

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

// Pedidos recibidos por Telegram y marcas de idempotencia para webhooks.
const tablaPedidosTelegram = new dynamodb.Table(pilaDatos, "TablaPedidosTelegram", {
  partitionKey: { name: "negocio", type: dynamodb.AttributeType.STRING },
  sortKey: { name: "orden", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expira",
  removalPolicy: RemovalPolicy.RETAIN,
});

// 1.7b DynamoDB: la caja de cada negocio (turnos, entradas y salidas). Ver amplify/functions/caja/turnos.ts
//      Partición = negocio: cada negocio lee SOLO sus filas con una consulta directa.
const tablaCaja = new dynamodb.Table(pilaDatos, "TablaCaja", {
  partitionKey: { name: "negocio", type: dynamodb.AttributeType.STRING },
  sortKey: { name: "clave", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true }, // es plata: se puede recuperar hasta 35 días atrás
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.7c DynamoDB: PQR (peticiones, quejas y reclamos). Clave = radicado (PQR-20261213-AB12).
//      El índice "porAutor" lista rápido "Mis PQR" de cada usuario, de la más nueva a la más vieja.
const tablaPqr = new dynamodb.Table(pilaDatos, "TablaPqr", {
  partitionKey: { name: "radicado", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  removalPolicy: RemovalPolicy.DESTROY,
});
tablaPqr.addGlobalSecondaryIndex({
  indexName: "porAutor",
  partitionKey: { name: "autor_sub", type: dynamodb.AttributeType.STRING },
  sortKey: { name: "creada", type: dynamodb.AttributeType.STRING },
});

// 1.8 DynamoDB: a qué negocio pertenece cada usuario (sub de Cognito -> negocio_id y rol).
//     El índice "porNegocio" lista rápido el equipo de un negocio.
const tablaMiembros = new dynamodb.Table(pilaDatos, "TablaMiembros", {
  partitionKey: { name: "sub", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
});
tablaMiembros.addGlobalSecondaryIndex({
  indexName: "porNegocio",
  partitionKey: { name: "negocio_id", type: dynamodb.AttributeType.STRING },
});

// 1.9 DynamoDB: los negocios que usan VendeMás (los crea el equipo VendeMás al aprobar una solicitud)
const tablaNegocios = new dynamodb.Table(pilaDatos, "TablaNegocios", {
  partitionKey: { name: "negocio_id", type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
});

// 1.10 Athena (catálogo de Glue): las 4 tablas SEPARADAS POR NEGOCIO.
//      Cada negocio tiene su carpeta: s3://<bucket>/vendemas-n/<tabla>/negocio=<id>/
//      "Proyección inyectada": Athena RECHAZA cualquier consulta que no diga
//      negocio = '...'. Así es imposible leer por error los datos de todos.
const columnasTexto = (nombres: string[]) => nombres.map((name) => ({ name, type: "string" }));
const tablasNegocio: Record<string, { name: string; type: string }[]> = {
  ventas: columnasTexto(["venta_id", "fecha", "dia_semana", "cliente_id", "producto_id", "cantidad", "precio_unitario", "total", "canal", "medio_pago"]),
  productos: columnasTexto([
    "producto_id", "nombre", "categoria", "costo", "precio", "inventario_actual", "activo",
    "tipo", "codigo_barras", "subcategoria", "marca", "presentacion", "unidad_medida", "iva_porcentaje",
    "stock_minimo", "proveedor", "fecha_vencimiento", "ubicacion", "duracion_minutos", "descripcion",
  ]),
  clientes: columnasTexto(["cliente_id", "nombre", "barrio", "fecha_registro", "telefono"]),
  chats: [
    { name: "chat_id", type: "string" }, { name: "cliente_id", type: "string" }, { name: "fecha", type: "string" },
    { name: "minutos_primera_respuesta", type: "int" }, { name: "envio_foto", type: "boolean" },
    { name: "objecion", type: "string" }, { name: "compro", type: "boolean" }, { name: "texto", type: "string" },
  ],
};
for (const [tabla, columnas] of Object.entries(tablasNegocio)) {
  const esCsv = tabla !== "chats"; // los chats son JSON (una línea por chat)
  new glue.CfnTable(pilaDatos, `TablaGlue-${tabla}`, {
    catalogId: cuenta,
    databaseName: BASE_DATOS,
    tableInput: {
      name: `${tabla}_n`,
      tableType: "EXTERNAL_TABLE",
      partitionKeys: [{ name: "negocio", type: "string" }],
      parameters: {
        classification: esCsv ? "csv" : "json",
        ...(esCsv ? { "skip.header.line.count": "1" } : {}),
        "projection.enabled": "true",
        "projection.negocio.type": "injected",
        "storage.location.template": `s3://${BUCKET_DATOS}/vendemas-n/${tabla}/negocio=\${negocio}/`,
      },
      storageDescriptor: {
        location: `s3://${BUCKET_DATOS}/vendemas-n/${tabla}/`,
        columns: columnas,
        inputFormat: "org.apache.hadoop.mapred.TextInputFormat",
        outputFormat: "org.apache.hadoop.hive.ql.io.HiveIgnoreKeyTextOutputFormat",
        serdeInfo: esCsv
          ? { serializationLibrary: "org.apache.hadoop.hive.serde2.OpenCSVSerde", parameters: { separatorChar: ",", quoteChar: "\"", escapeChar: "\\" } }
          : { serializationLibrary: "org.openx.data.jsonserde.JsonSerDe" },
      },
    },
  });
}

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
const lambdaCaja = backend.caja.resources.lambda;
const lambdaCuenta = backend.cuenta.resources.lambda;
const lambdaIntegracion = backend.integracion.resources.lambda;
const lambdaPqr = backend.pqr.resources.lambda;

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
for (const fn of [backend.demoEntrar, backend.equipo, backend.solicitudes]) {
  fn.addEnvironment("USER_POOL_ID", userPool.userPoolId);
}
backend.demoEntrar.addEnvironment("CLIENT_ID", userPoolClient.userPoolClientId);

// 2.1b CADA NEGOCIO, SUS DATOS: todas las Lambdas que atienden a un negocio leen
//      TablaMiembros (¿de qué negocio eres?) y TablaNegocios (nombre del negocio)
const lambdasDeNegocio = {
  accionesDeHoy: lambdaAcciones, marcarHecha: lambdaHecha, adn: lambdaAdn, reportes: lambdaReportes, asistente: lambdaAsistente,
  subirVentas: lambdaSubir, caja: lambdaCaja, cuenta: lambdaCuenta, equipo: lambdaEquipo, solicitudes: lambdaSolicitudes,
  integracion: lambdaIntegracion, pqr: lambdaPqr,
};
for (const [nombre, fn] of Object.entries(lambdasDeNegocio)) {
  const funcion = backend[nombre as keyof typeof lambdasDeNegocio];
  funcion.addEnvironment("TABLA_MIEMBROS", tablaMiembros.tableName);
  funcion.addEnvironment("TABLA_NEGOCIOS", tablaNegocios.tableName);
  tablaMiembros.grantReadData(fn);
  tablaNegocios.grantReadData(fn);
}
// Escriben en TablaMiembros: cuenta (acepta términos), equipo (invita/retira) y solicitudes (crea al dueño)
for (const fn of [lambdaCuenta, lambdaEquipo, lambdaSolicitudes]) tablaMiembros.grantReadWriteData(fn);
// Escriben en TablaNegocios: solicitudes (crea el negocio) y asistente (cambia el nombre en Mi negocio)
for (const fn of [lambdaSolicitudes, lambdaAsistente]) tablaNegocios.grantReadWriteData(fn);

// 2.2 DynamoDB: una Lambda solo lee y la otra solo escribe
tablaHechas.grantReadData(lambdaAcciones);
tablaHechas.grantWriteData(lambdaHecha);
// Caché: acciones-de-hoy lee y escribe; el inicio público (demo-resumen) SOLO lee
tablaCache.grantReadWriteData(lambdaAcciones);
tablaCache.grantReadData(lambdaResumen);
tablaCache.grantReadWriteData(lambdaReportes);
tablaCache.grantReadWriteData(lambdaAdn); // el ADN en vivo también se guarda 1 día
// Cargar datos y la Caja BORRAN la caché del día de su negocio (los datos cambiaron)
tablaCache.grantWriteData(lambdaSubir);
tablaCache.grantWriteData(lambdaCaja);
for (const fn of [backend.subirVentas, backend.caja, backend.cuenta]) fn.addEnvironment("TABLA_CACHE", tablaCache.tableName);
// La caja (turnos y movimientos): la usa la Lambda caja; "Borrar mis datos" también la limpia
tablaCaja.grantReadWriteData(lambdaCaja);
tablaCaja.grantReadWriteData(lambdaCuenta);
for (const fn of [backend.caja, backend.cuenta]) fn.addEnvironment("TABLA_CAJA", tablaCaja.tableName);
// "Borrar mis datos" (cuenta): borra la configuración, la caché y las marcas de SU negocio
tablaCache.grantReadWriteData(lambdaCuenta);
tablaHechas.grantReadWriteData(lambdaCuenta);
tablaConfig.grantReadWriteData(lambdaCuenta);
backend.cuenta.addEnvironment("TABLA_HECHAS", tablaHechas.tableName);
backend.cuenta.addEnvironment("TABLA_CONFIG", tablaConfig.tableName);

// 2.2b Archivos de cada negocio en S3 (carpeta vendemas-n/):
//      - Cargar datos y la Caja: leer y escribir (NO pueden borrar)
//      - cuenta: leer y BORRAR (solo para "Borrar mis datos")
//      El código siempre arma la ruta con el negocio del usuario (compartido/archivos-negocio.ts).
for (const fn of [lambdaSubir, lambdaCaja, lambdaIntegracion]) {
  bucket.grantRead(fn, "vendemas-n/*");
  bucket.grantPut(fn, "vendemas-n/*");
}
// Integración con la caja externa: guarda la huella de la llave (TablaConfig), lee los productos
// del negocio, agrega las ventas a su carpeta y borra la caché del día (los datos cambiaron)
tablaConfig.grantReadWriteData(lambdaIntegracion);
tablaCache.grantWriteData(lambdaIntegracion);
backend.integracion.addEnvironment("TABLA_CONFIG", tablaConfig.tableName);
backend.integracion.addEnvironment("TABLA_CACHE", tablaCache.tableName);
backend.integracion.addEnvironment("BUCKET_DATOS", BUCKET_DATOS);
bucket.grantPut(lambdaSubir, "vendemas/demo-subidas/*"); // modo demo: carpeta que Athena NO lee
bucket.grantRead(lambdaCuenta, "vendemas-n/*");
bucket.grantDelete(lambdaCuenta, "vendemas-n/*");
for (const fn of [backend.subirVentas, backend.caja, backend.cuenta]) fn.addEnvironment("BUCKET_DATOS", BUCKET_DATOS);
// Solicitudes: la misma Lambda guarda (POST pública) y lista (GET de administrador)
tablaSolicitudes.grantReadWriteData(lambdaSolicitudes);
backend.solicitudes.addEnvironment("TABLA_SOLICITUDES", tablaSolicitudes.tableName);

// 2.2b Aviso por correo al equipo VendeMás cuando llega una solicitud nueva (SNS).
//      El tema vive en la MISMA pila que la Lambda: si estuviera en la pila de alarmas
//      se formaría un círculo (las alarmas ya dependen de las Lambdas).
//      El correo NO va en el código: es el mismo CORREO_ALERTAS del despliegue.
const temaSolicitudes = new sns.Topic(Stack.of(lambdaSolicitudes), "TemaSolicitudes", {
  displayName: "Solicitudes VendeMás",
});
if (process.env.CORREO_ALERTAS) {
  temaSolicitudes.addSubscription(new subs.EmailSubscription(process.env.CORREO_ALERTAS));
}
temaSolicitudes.grantPublish(lambdaSolicitudes); // solo esta Lambda puede publicar

// 2.2d Panel de control del Admin VendeMás: LEER el estado de las alarmas y el gasto del mes.
//      Solo lectura: no puede cambiar alarmas ni presupuestos.
lambdaSolicitudes.addToRolePolicy(new iam.PolicyStatement({
  actions: ["cloudwatch:DescribeAlarms"],
  resources: ["*"], // listar alarmas no acepta un recurso concreto; el código filtra las "vendemas-"
}));
lambdaSolicitudes.addToRolePolicy(new iam.PolicyStatement({
  actions: ["budgets:ViewBudget"],
  resources: [`arn:aws:budgets::${cuenta}:budget/*`],
}));
backend.solicitudes.addEnvironment("CUENTA_AWS", cuenta);
backend.solicitudes.addEnvironment("TEMA_SOLICITUDES", temaSolicitudes.topicArn);

// Uso de la plataforma (Admin VendeMás): SOLO LECTURA de la actividad de cada negocio, para contar
// (turnos de caja, acciones hechas, preguntas al asistente, pedidos y ADN). Nunca escribe en ellas.
for (const [tabla, variable] of [
  [tablaCaja, "TABLA_CAJA"], [tablaHechas, "TABLA_HECHAS"], [tablaHistorial, "TABLA_HISTORIAL"],
  [tablaPedidosTelegram, "TABLA_PEDIDOS_TELEGRAM"], [tablaCache, "TABLA_CACHE"],
] as const) {
  tabla.grantReadData(lambdaSolicitudes);
  backend.solicitudes.addEnvironment(variable, tabla.tableName);
}
// Saber QUÉ negocios conectaron Telegram: solo los nombres de los parámetros (no lee los tokens)
lambdaSolicitudes.addToRolePolicy(new iam.PolicyStatement({ actions: ["ssm:DescribeParameters"], resources: ["*"] }));

// 2.2c PQR: su tabla, las capturas en S3 (SOLO la carpeta pqr/, que Athena no lee) y el
//      mismo aviso por correo de las solicitudes (está en la misma pila: sin círculos)
tablaPqr.grantReadWriteData(lambdaPqr);
bucket.grantPut(lambdaPqr, "pqr/*");
bucket.grantRead(lambdaPqr, "pqr/*"); // para firmar el enlace temporal de la captura
temaSolicitudes.grantPublish(lambdaPqr);
backend.pqr.addEnvironment("TABLA_PQR", tablaPqr.tableName);
backend.pqr.addEnvironment("BUCKET_DATOS", BUCKET_DATOS);
backend.pqr.addEnvironment("TEMA_AVISOS", temaSolicitudes.topicArn);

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
  bucket.grantRead(fn, "vendemas/*");             // leer los datos de las 4 tablas (respaldo)
  bucket.grantRead(fn, "vendemas-n/*");           // leer las tablas separadas por negocio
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
// Leer el texto de las CAPTURAS de chat con Amazon Rekognition (DetectText), como en la clase 7.
// (Textract está bloqueado en la cuenta del hackathon por la organización.) Las imágenes van en la
// misma petición (bytes), así que no se necesita S3 ni ningún otro permiso.
lambdaChat.addToRolePolicy(new iam.PolicyStatement({
  actions: ["rekognition:DetectText"],
  resources: ["*"], // DetectText con bytes no usa recursos con ARN
}));
lambdaAsistente.addToRolePolicy(permisoIA);

// 2.4b Asistente: leer/guardar los datos del negocio y escribir/leer su historial
tablaConfig.grantReadWriteData(lambdaAsistente);
tablaHistorial.grantReadWriteData(lambdaAsistente);
tablaPedidosTelegram.grantReadWriteData(lambdaAsistente);
backend.asistente.addEnvironment("TABLA_CONFIG", tablaConfig.tableName);
backend.asistente.addEnvironment("TABLA_HISTORIAL", tablaHistorial.tableName);
backend.asistente.addEnvironment("TABLA_PEDIDOS_TELEGRAM", tablaPedidosTelegram.tableName);
backend.asistente.addEnvironment("BUCKET_DATOS", BUCKET_DATOS);
lambdaAsistente.addToRolePolicy(new iam.PolicyStatement({
  actions: ["ssm:GetParameter", "ssm:PutParameter", "ssm:DeleteParameter"],
  resources: [`arn:aws:ssm:${region}:${cuenta}:parameter/vendemas/telegram/*`],
}));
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

// 2.6 Usuarios en Cognito:
//     - solicitudes: crear al dueño de un negocio aprobado y meterlo a su grupo
//     - equipo:      invitar colaboradores y retirarlos (deshabilitar, nunca borrar)
lambdaSolicitudes.addToRolePolicy(new iam.PolicyStatement({
  actions: ["cognito-idp:AdminCreateUser", "cognito-idp:AdminAddUserToGroup"],
  resources: [userPool.userPoolArn],
}));
lambdaEquipo.addToRolePolicy(new iam.PolicyStatement({
  actions: ["cognito-idp:AdminCreateUser", "cognito-idp:AdminAddUserToGroup", "cognito-idp:AdminDisableUser"],
  resources: [userPool.userPoolArn],
}));

// =====================================================================
// 3. API: API Gateway (HTTP API) con las rutas de docs/contrato.md (Clase 4)
// =====================================================================
const pilaApi = backend.createStack("vendemas-api");

// Desde qué páginas se puede llamar a la API con el navegador (CORS). Antes era "*" (cualquiera).
// Solo las páginas de Amplify Hosting (main = la pública; develop = el ambiente de pruebas de la
// rama Develop) y el computador de desarrollo. Se puede cambiar al desplegar con
// ORIGENES_PERMITIDOS="https://a.com,https://b.com" (sin tocar el código).
// Las cajas externas y Telegram no usan navegador: CORS no las afecta.
const ORIGENES_PERMITIDOS = (process.env.ORIGENES_PERMITIDOS
  ?? "https://main.d2i5vkwjn22ek7.amplifyapp.com,https://develop.d2i5vkwjn22ek7.amplifyapp.com,http://localhost:5173,http://localhost:4173")
  .split(",").map((origen) => origen.trim()).filter(Boolean);

const api = new apigwv2.HttpApi(pilaApi, "ApiVendeMas", {
  apiName: "vendemas-api",
  corsPreflight: {
    allowOrigins: ORIGENES_PERMITIDOS,
    allowMethods: [apigwv2.CorsHttpMethod.GET, apigwv2.CorsHttpMethod.POST, apigwv2.CorsHttpMethod.PUT, apigwv2.CorsHttpMethod.DELETE],
    allowHeaders: ["content-type", "authorization"], // authorization = el token de Cognito
  },
});

// El "portero" de la API: solo deja pasar peticiones con un token válido de NUESTRO Cognito.
// Si el token falta o está vencido, API Gateway responde 401 sin despertar la Lambda (no cuesta).
const autorizador = new HttpUserPoolAuthorizer("AutorizadorCognito", userPool, {
  userPoolClients: [userPoolClient],
});

// Agrega una ruta. Por defecto es PRIVADA (pide login); publica = true solo para la demo.
// Se guardan todas para que el "stage" (con los límites por ruta) se cree DESPUÉS de ellas.
const rutasCreadas: apigwv2.HttpRoute[] = [];
const ruta = (path: string, metodo: apigwv2.HttpMethod, id: string, fn: typeof lambdaAcciones, publica = false) =>
  rutasCreadas.push(...api.addRoutes({
    path,
    methods: [metodo],
    integration: new HttpLambdaIntegration(id, fn),
    authorizer: publica ? undefined : autorizador,
  }));

// Rutas privadas (cualquier usuario con sesión)
ruta("/acciones", apigwv2.HttpMethod.GET, "RutaAcciones", lambdaAcciones);
ruta("/adn", apigwv2.HttpMethod.GET, "RutaAdn", lambdaAdn);
ruta("/analizar-chat", apigwv2.HttpMethod.POST, "RutaAnalizarChat", lambdaChat);
ruta("/acciones/{id}/hecha", apigwv2.HttpMethod.POST, "RutaMarcarHecha", lambdaHecha);
// Rutas privadas de administrador (la Lambda revisa el rol y responde 403 al colaborador)
ruta("/equipo", apigwv2.HttpMethod.GET, "RutaEquipo", lambdaEquipo);
ruta("/solicitudes", apigwv2.HttpMethod.GET, "RutaSolicitudesListar", lambdaSolicitudes);
// Registro propio: la cuenta recién verificada crea SU negocio (si cumple los requisitos)
ruta("/negocio/registrar", apigwv2.HttpMethod.POST, "RutaNegocioRegistrar", lambdaSolicitudes);
// Consola del Admin VendeMás: Panel de control y suspender/reactivar negocios
ruta("/plataforma/resumen", apigwv2.HttpMethod.GET, "RutaPlataformaResumen", lambdaSolicitudes);
ruta("/plataforma/uso", apigwv2.HttpMethod.GET, "RutaPlataformaUso", lambdaSolicitudes);
ruta("/plataforma/negocios/{id}/estado", apigwv2.HttpMethod.POST, "RutaPlataformaNegocioEstado", lambdaSolicitudes);
ruta("/asistente/responder", apigwv2.HttpMethod.POST, "RutaAsistenteResponder", lambdaAsistente);
ruta("/asistente/estadisticas", apigwv2.HttpMethod.GET, "RutaAsistenteEstadisticas", lambdaAsistente);
ruta("/asistente/telegram", apigwv2.HttpMethod.GET, "RutaTelegramEstado", lambdaAsistente);
ruta("/asistente/telegram", apigwv2.HttpMethod.PUT, "RutaTelegramConectar", lambdaAsistente);
ruta("/asistente/telegram", apigwv2.HttpMethod.DELETE, "RutaTelegramDesconectar", lambdaAsistente);
ruta("/asistente/pedidos", apigwv2.HttpMethod.GET, "RutaTelegramPedidos", lambdaAsistente);
ruta("/asistente/pedidos/{id}/estado", apigwv2.HttpMethod.POST, "RutaTelegramPedidoEstado", lambdaAsistente);
ruta("/negocio", apigwv2.HttpMethod.GET, "RutaNegocioLeer", lambdaAsistente);
ruta("/negocio", apigwv2.HttpMethod.PUT, "RutaNegocioGuardar", lambdaAsistente); // la Lambda exige administrador
ruta("/clientes", apigwv2.HttpMethod.GET, "RutaClientes", lambdaReportes);
ruta("/reportes/ventas", apigwv2.HttpMethod.GET, "RutaReporteVentas", lambdaReportes);
ruta("/subir-ventas", apigwv2.HttpMethod.POST, "RutaSubirVentas", lambdaSubir); // "Cargar datos": la Lambda exige administrador
// Caja (administrador y colaborador; editar productos solo administrador)
ruta("/productos", apigwv2.HttpMethod.GET, "RutaProductos", lambdaCaja);
ruta("/productos/{id}", apigwv2.HttpMethod.PUT, "RutaProductoEditar", lambdaCaja);
ruta("/caja/clientes", apigwv2.HttpMethod.GET, "RutaCajaClientes", lambdaCaja);
ruta("/caja/clientes", apigwv2.HttpMethod.POST, "RutaCajaClienteNuevo", lambdaCaja);
ruta("/caja/venta", apigwv2.HttpMethod.POST, "RutaCajaVenta", lambdaCaja);
ruta("/caja/turno", apigwv2.HttpMethod.GET, "RutaCajaTurno", lambdaCaja);
ruta("/caja/turno/abrir", apigwv2.HttpMethod.POST, "RutaCajaTurnoAbrir", lambdaCaja);
ruta("/caja/movimientos", apigwv2.HttpMethod.POST, "RutaCajaMovimiento", lambdaCaja);
ruta("/caja/turno/cerrar", apigwv2.HttpMethod.POST, "RutaCajaTurnoCerrar", lambdaCaja);
ruta("/caja/turnos", apigwv2.HttpMethod.GET, "RutaCajaTurnos", lambdaCaja);
// Mi cuenta: quién soy, términos, guía de primer uso, borrar mis datos
ruta("/yo", apigwv2.HttpMethod.GET, "RutaYo", lambdaCuenta);
ruta("/terminos/aceptar", apigwv2.HttpMethod.POST, "RutaTerminosAceptar", lambdaCuenta);
ruta("/negocio/estado", apigwv2.HttpMethod.GET, "RutaNegocioEstado", lambdaCuenta);
ruta("/negocio/datos", apigwv2.HttpMethod.DELETE, "RutaNegocioBorrarDatos", lambdaCuenta);
// Equipo del negocio (administrador)
ruta("/equipo", apigwv2.HttpMethod.POST, "RutaEquipoInvitar", lambdaEquipo);
ruta("/equipo/{sub}/retirar", apigwv2.HttpMethod.POST, "RutaEquipoRetirar", lambdaEquipo);
// Equipo VendeMás (rol plataforma): aprobar negocios nuevos
ruta("/solicitudes/{id}/aprobar", apigwv2.HttpMethod.POST, "RutaSolicitudAprobar", lambdaSolicitudes);
ruta("/solicitudes/{id}/rechazar", apigwv2.HttpMethod.POST, "RutaSolicitudRechazar", lambdaSolicitudes);
ruta("/plataforma/negocios", apigwv2.HttpMethod.GET, "RutaPlataformaNegocios", lambdaSolicitudes);
// Rutas públicas
ruta("/demo/entrar", apigwv2.HttpMethod.POST, "RutaDemoEntrar", lambdaDemo, true);
ruta("/demo/resumen", apigwv2.HttpMethod.GET, "RutaDemoResumen", lambdaResumen, true);
ruta("/solicitudes", apigwv2.HttpMethod.POST, "RutaSolicitudesCrear", lambdaSolicitudes, true);
// Webhook de WhatsApp Business: Meta no usa nuestro login, así que se protege con su firma
ruta("/webhook/whatsapp", apigwv2.HttpMethod.GET, "RutaWebhookVerificar", lambdaAsistente, true);
ruta("/webhook/whatsapp", apigwv2.HttpMethod.POST, "RutaWebhookMensajes", lambdaAsistente, true);
ruta("/webhook/telegram/{negocio}", apigwv2.HttpMethod.POST, "RutaWebhookTelegram", lambdaAsistente, true);
// Conectar la caja que el negocio ya usa: el dueño maneja la llave; la caja externa envía ventas
// sin login de Cognito (la protege la llave secreta del encabezado x-api-key)
ruta("/integracion", apigwv2.HttpMethod.GET, "RutaIntegracion", lambdaIntegracion);
ruta("/integracion/llave", apigwv2.HttpMethod.POST, "RutaIntegracionLlave", lambdaIntegracion);
ruta("/integracion/llave", apigwv2.HttpMethod.DELETE, "RutaIntegracionLlaveBorrar", lambdaIntegracion);
ruta("/integracion/ventas", apigwv2.HttpMethod.POST, "RutaIntegracionVentas", lambdaIntegracion, true);
// PQR: los usuarios y el Admin con login; los visitantes sin login (con límite de peticiones)
ruta("/pqr", apigwv2.HttpMethod.POST, "RutaPqrCrear", lambdaPqr);
ruta("/pqr/mias", apigwv2.HttpMethod.GET, "RutaPqrMias", lambdaPqr);
ruta("/pqr", apigwv2.HttpMethod.GET, "RutaPqrTodas", lambdaPqr);
ruta("/pqr/resumen", apigwv2.HttpMethod.GET, "RutaPqrResumen", lambdaPqr);
ruta("/pqr/{radicado}/estado", apigwv2.HttpMethod.POST, "RutaPqrEstado", lambdaPqr);
ruta("/pqr/publica", apigwv2.HttpMethod.POST, "RutaPqrPublica", lambdaPqr, true);
ruta("/pqr/consulta", apigwv2.HttpMethod.POST, "RutaPqrConsultar", lambdaPqr, true);
// La dirección del webhook NO se pasa como variable (api.apiEndpoint): eso haría que la Lambda
// dependa de la API y la API de la Lambda (dependencia circular). La Lambda la saca de la petición.

// Límite de peticiones: la demo es pública, así nadie puede abusar (ni gastar la IA)
const etapa = api.defaultStage!.node.defaultChild as apigwv2.CfnStage;
// Sin esto, CloudFormation puede configurar el límite de una ruta que todavía no existe (falla con 404)
for (const r of rutasCreadas) etapa.node.addDependency(r);
etapa.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };
// Límites más estrictos en lo que usa la IA o es público (cuidan el presupuesto ante un abuso)
// (routeSettings va directo a CloudFormation, por eso los nombres van con mayúscula inicial)
etapa.routeSettings = {
  "POST /asistente/responder": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /analizar-chat": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /demo/entrar": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /solicitudes": { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 3 },
  "POST /caja/venta": { ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 },
  "DELETE /negocio/datos": { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 2 },
  "POST /integracion/ventas": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  "POST /pqr/publica": { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 3 },
  "POST /negocio/registrar": { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 3 },
  "POST /pqr/consulta": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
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
  "subir-ventas": lambdaSubir, reportes: lambdaReportes, caja: lambdaCaja, cuenta: lambdaCuenta, integracion: lambdaIntegracion, pqr: lambdaPqr,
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

// Tablero de CloudWatch "VendeMas": la salud de la plataforma en una sola pantalla
// (se abre en la consola de AWS → CloudWatch → Paneles). Sirve para mostrar en el video y para
// ver de un vistazo si algo falla: uso, errores y velocidad de la API y de las Lambdas clave.
const lambdasClave = { Caja: lambdaCaja, Acciones: lambdaAcciones, Asistente: lambdaAsistente, "Cargar datos": lambdaSubir, PQR: lambdaPqr, Integración: lambdaIntegracion };
const porCincoMinutos = { period: Duration.minutes(5), statistic: "Sum" };
new cloudwatch.Dashboard(pilaAlarmas, "TableroVendeMas", {
  dashboardName: "VendeMas",
  widgets: [
    [new cloudwatch.TextWidget({ markdown: "# VendeMás · salud de la plataforma\nUso, errores y velocidad. Las alarmas avisan por correo (SNS).", width: 24, height: 2 })],
    [
      new cloudwatch.GraphWidget({ title: "API · peticiones y errores 5xx", width: 12, left: [api.metricCount(porCincoMinutos)], right: [api.metricServerError(porCincoMinutos)] }),
      new cloudwatch.GraphWidget({ title: "API · latencia p90 (ms)", width: 12, left: [api.metricLatency({ period: Duration.minutes(5), statistic: "p90" })] }),
    ],
    [
      new cloudwatch.GraphWidget({ title: "Lambdas clave · invocaciones", width: 12, left: Object.entries(lambdasClave).map(([nombre, fn]) => fn.metricInvocations({ ...porCincoMinutos, label: nombre })) }),
      new cloudwatch.GraphWidget({ title: "Lambdas clave · errores", width: 12, left: Object.entries(lambdasClave).map(([nombre, fn]) => fn.metricErrors({ ...porCincoMinutos, label: nombre })) }),
    ],
    [new cloudwatch.AlarmStatusWidget({ title: "Estado de las alarmas", width: 24, alarms: [alarmaApi] })],
  ],
});

// Control de costos (AWS Budgets): presupuesto mensual de USD 5 para toda la cuenta.
// Avisa por correo al 85 % del gasto real y si el pronóstico del mes pasa del 100 %.
if (process.env.CORREO_ALERTAS) {
  new budgets.CfnBudget(pilaAlarmas, "PresupuestoMensual", {
    budget: { budgetType: "COST", timeUnit: "MONTHLY", budgetLimit: { amount: 5, unit: "USD" } },
    notificationsWithSubscribers: [
      { notification: { notificationType: "ACTUAL", comparisonOperator: "GREATER_THAN", threshold: 85, thresholdType: "PERCENTAGE" },
        subscribers: [{ subscriptionType: "EMAIL", address: process.env.CORREO_ALERTAS }] },
      { notification: { notificationType: "FORECASTED", comparisonOperator: "GREATER_THAN", threshold: 100, thresholdType: "PERCENTAGE" },
        subscribers: [{ subscriptionType: "EMAIL", address: process.env.CORREO_ALERTAS }] },
    ],
  });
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
