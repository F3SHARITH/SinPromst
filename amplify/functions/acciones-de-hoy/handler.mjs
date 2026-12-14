// =====================================================================
// acciones-de-hoy · GET /acciones  (envoltura de Sharith)
// ---------------------------------------------------------------------
// Harold arma las 5 acciones (Athena + IA) en backend/funciones/acciones-de-hoy.
// Esta envoltura agrega tres cosas:
//   A. CADA NEGOCIO, SUS DATOS: las consultas solo ven las ventas del
//      negocio de quien pregunta (compartido/athena-negocio.mjs).
//   B. CACHÉ DIARIA POR NEGOCIO: las acciones se calculan UNA vez al día
//      y se guardan en DynamoDB con la clave "<negocio>#acciones#<fecha>".
//      El administrador puede pedir ?recalcular=1 (máximo cada 5 minutos).
//   C. "HECHAS": marca las acciones que el negocio ya completó hoy.
// =====================================================================
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { createHandler } from "../../../backend/funciones/acciones-de-hoy/handler.mjs";
import { ejecutarDelNegocio, hoyEnColombia } from "../compartido/athena-negocio.mjs";
import { esAdministrador } from "../compartido/roles";
import { negocioDelUsuario, negociosActivos, nombreDelNegocio } from "../compartido/negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const UN_DIA_SEGUNDOS = 24 * 60 * 60;
const CINCO_MINUTOS = 5 * 60 * 1000;

function responderJson(codigo, cuerpo) {
  return {
    statusCode: codigo,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(cuerpo),
  };
}

// A. Leer o calcular las acciones del día de UN negocio
async function accionesDelDia(negocioId, recalcular) {
  const clave = `${negocioId}#acciones#${hoyEnColombia()}`;

  // A1. ¿Ya están calculadas hoy? Recalcular solo si la caché tiene más de 5 minutos
  //     (así nadie puede disparar Athena + IA una y otra vez: cuesta plata)
  const guardadas = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
  const edadMs = Date.now() - new Date(guardadas.Item?.calculadoEn ?? 0).getTime();
  if (guardadas.Item?.datos && (!recalcular || edadMs < CINCO_MINUTOS)) {
    return { datos: guardadas.Item.datos, desdeCache: true };
  }

  // A2. No: se calculan con el código de Harold, pero con un "ejecutar" que SOLO ve este negocio
  const accionesDeHarold = createHandler({
    ejecutar: ejecutarDelNegocio(negocioId),
    negocio: await nombreDelNegocio(negocioId),
  });
  const respuesta = await accionesDeHarold();
  if (respuesta.statusCode !== 200) return { error: respuesta };
  const datos = JSON.parse(respuesta.body);

  // A3. Se guardan dos copias: la del día y "la última" (la de la demo la lee el inicio público).
  //     "expira" hace que DynamoDB las borre solas (TTL) y la tabla no crece.
  const expira = Math.floor(Date.now() / 1000) + 2 * UN_DIA_SEGUNDOS;
  const calculadoEn = new Date().toISOString();
  await Promise.all([
    dynamo.send(new PutCommand({ TableName: process.env.TABLA_CACHE, Item: { clave, datos, calculadoEn, expira } })),
    dynamo.send(new PutCommand({ TableName: process.env.TABLA_CACHE, Item: { clave: `${negocioId}#acciones#ultima`, datos, calculadoEn, expira: expira + 5 * UN_DIA_SEGUNDOS } })),
  ]);
  return { datos, desdeCache: false };
}

export const handler = async (evento) => {
  const inicio = Date.now();

  // 0. EventBridge llama cada madrugada con { precalentar: true }: deja listas las acciones
  //    de CADA negocio activo, para que su primer visitante no espere los ~10 s de Athena + IA
  if (evento?.precalentar) {
    for (const negocioId of await negociosActivos()) {
      try {
        const { datos } = await accionesDelDia(negocioId, false);
        console.log(JSON.stringify({ nivel: "info", evento: "acciones_precalentadas", negocio: negocioId, cantidad: datos?.acciones?.length ?? 0 }));
      } catch (error) {
        console.error(JSON.stringify({ nivel: "error", evento: "precalentar_fallo", negocio: negocioId, mensaje: error.message }));
      }
    }
    return { ok: true };
  }

  // 1. ¿De qué negocio es? (lo dice el servidor, no el navegador)
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return responderJson(403, { error: "Tu usuario no pertenece a ningún negocio" });

  // 2. Recalcular es solo para el administrador (gasta Athena y la IA)
  const recalcular = evento.queryStringParameters?.recalcular === "1";
  if (recalcular && !esAdministrador(evento)) {
    return responderJson(403, { error: "Tu rol no tiene acceso a esta acción" });
  }

  // 3. Acciones del día (de la caché o recién calculadas)
  let resultado;
  try {
    resultado = await accionesDelDia(miembro.negocioId, recalcular);
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "cache_acciones_fallo", mensaje: error.message }));
    resultado = { error: responderJson(502, { error: "No pudimos traer tus acciones de hoy. Intenta de nuevo." }) };
  }
  if (resultado.error) return resultado.error;
  const cuerpo = structuredClone(resultado.datos);

  if (miembro.esDemo) {
    for (const accion of cuerpo.acciones) accion.hecha = false;
    return responderJson(200, { ...cuerpo, desde_cache: resultado.desdeCache, es_demo: true });
  }

  // 4. Marcar las hechas: se guardan como "<negocio>#<fecha>#a1"; solo cuentan las de HOY y de ESTE negocio
  try {
    const prefijo = `${miembro.negocioId}#${hoyEnColombia()}#`;
    const hechas = await dynamo.send(new ScanCommand({
      TableName: process.env.TABLA_HECHAS,
      FilterExpression: "begins_with(id, :prefijo)",
      ExpressionAttributeValues: { ":prefijo": prefijo },
    }));
    const idsHechos = new Set((hechas.Items ?? []).map((item) => String(item.id).slice(prefijo.length)));
    for (const accion of cuerpo.acciones) {
      accion.hecha = idsHechos.has(accion.id);
    }
  } catch (error) {
    // Si DynamoDB falla, igual mostramos las acciones (sin marcar) en vez de dar error
    console.error(JSON.stringify({ nivel: "error", evento: "leer_hechas_fallo", mensaje: error.message }));
  }

  console.log(JSON.stringify({ nivel: "info", evento: "acciones_respuesta", negocio: miembro.negocioId, desde_cache: resultado.desdeCache, ms: Date.now() - inicio }));
  return responderJson(200, { ...cuerpo, desde_cache: resultado.desdeCache, es_demo: false });
};
