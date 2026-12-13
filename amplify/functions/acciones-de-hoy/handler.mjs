// =====================================================================
// acciones-de-hoy · GET /acciones  (envoltura de Sharith)
// ---------------------------------------------------------------------
// Harold arma las 5 acciones (Athena + IA) en backend/funciones/acciones-de-hoy.
// Esta envoltura agrega dos cosas:
//   A. CACHÉ DIARIA: las acciones se calculan UNA vez al día y se guardan
//      en DynamoDB. Las demás visitas del día las leen de ahí (menos de 1 s
//      en vez de ~10 s, y sin volver a gastar Athena ni la IA).
//      El administrador puede pedir ?recalcular=1 para calcularlas de nuevo.
//   B. "HECHAS" (tarea T5): marca las acciones que la tienda ya completó.
// =====================================================================
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { createHandler } from "../../../backend/funciones/acciones-de-hoy/handler.mjs";
import { esAdministrador } from "../compartido/roles";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const accionesDeHarold = createHandler();
const UN_DIA_SEGUNDOS = 24 * 60 * 60;
const CINCO_MINUTOS = 5 * 60 * 1000;

// Fecha de hoy en Colombia (AAAA-MM-DD): la clave de la caché del día
function hoyEnColombia() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

function responderJson(codigo, cuerpo) {
  return {
    statusCode: codigo,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(cuerpo),
  };
}

// A. Leer o calcular las acciones del día
async function accionesDelDia(evento, recalcular) {
  const clave = `acciones#${hoyEnColombia()}`;

  // A1. ¿Ya están calculadas hoy? Recalcular solo si la caché tiene más de 5 minutos
  //     (así nadie puede disparar Athena + IA una y otra vez: cuesta plata)
  const guardadas = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
  const edadMs = Date.now() - new Date(guardadas.Item?.calculadoEn ?? 0).getTime();
  if (guardadas.Item?.datos && (!recalcular || edadMs < CINCO_MINUTOS)) {
    return { datos: guardadas.Item.datos, desdeCache: true };
  }

  // A2. No: se calculan con el código de Harold
  const respuesta = await accionesDeHarold(evento);
  if (respuesta.statusCode !== 200) return { error: respuesta };
  const datos = JSON.parse(respuesta.body);

  // A3. Se guardan dos copias: la del día y "la última" (la lee el inicio público).
  //     "expira" hace que DynamoDB las borre solas (TTL) y la tabla no crece.
  const expira = Math.floor(Date.now() / 1000) + 2 * UN_DIA_SEGUNDOS;
  const calculadoEn = new Date().toISOString();
  await Promise.all([
    dynamo.send(new PutCommand({ TableName: process.env.TABLA_CACHE, Item: { clave, datos, calculadoEn, expira } })),
    dynamo.send(new PutCommand({ TableName: process.env.TABLA_CACHE, Item: { clave: "acciones#ultima", datos, calculadoEn, expira: expira + 5 * UN_DIA_SEGUNDOS } })),
  ]);
  return { datos, desdeCache: false };
}

export const handler = async (evento) => {
  const inicio = Date.now();

  // 0. EventBridge llama cada madrugada con { precalentar: true }: deja listas las acciones del día
  //    para que el primer visitante no espere los ~10 s de Athena + IA
  if (evento?.precalentar) {
    const { datos } = await accionesDelDia(evento, false);
    console.log(JSON.stringify({ nivel: "info", evento: "acciones_precalentadas", cantidad: datos?.acciones?.length ?? 0 }));
    return { ok: true };
  }

  // 1. Recalcular es solo para el administrador (gasta Athena y la IA)
  const recalcular = evento.queryStringParameters?.recalcular === "1";
  if (recalcular && !esAdministrador(evento)) {
    return responderJson(403, { error: "Tu rol no tiene acceso a esta acción" });
  }

  // 2. Acciones del día (de la caché o recién calculadas)
  let resultado;
  try {
    resultado = await accionesDelDia(evento, recalcular);
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "cache_acciones_fallo", mensaje: error.message }));
    resultado = { error: responderJson(502, { error: "No pudimos traer tus acciones de hoy. Intenta de nuevo." }) };
  }
  if (resultado.error) return resultado.error;
  const cuerpo = structuredClone(resultado.datos);

  // 3. Marcar las hechas (tabla pequeña: un Scan basta)
  try {
    const hechas = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_HECHAS }));
    // Las marcas se guardan como "2026-12-13#a1": solo cuentan las de HOY
    const prefijo = `${hoyEnColombia()}#`;
    const idsHechos = new Set((hechas.Items ?? []).map((item) => String(item.id)).filter((id) => id.startsWith(prefijo)).map((id) => id.slice(prefijo.length)));
    for (const accion of cuerpo.acciones) {
      accion.hecha = idsHechos.has(accion.id);
    }
  } catch (error) {
    // Si DynamoDB falla, igual mostramos las acciones (sin marcar) en vez de dar error
    console.error(JSON.stringify({ nivel: "error", evento: "leer_hechas_fallo", mensaje: error.message }));
  }

  console.log(JSON.stringify({ nivel: "info", evento: "acciones_respuesta", desde_cache: resultado.desdeCache, ms: Date.now() - inicio }));
  return responderJson(200, { ...cuerpo, desde_cache: resultado.desdeCache });
};
