// =====================================================================
// acciones-de-hoy · GET /acciones  (envoltura de Sharith)
// ---------------------------------------------------------------------
// Harold arma las 5 acciones (Athena + IA) en backend/funciones/acciones-de-hoy.
// Esta envoltura agrega la parte de Sharith (T5): marca como "hecha" las
// acciones que la tienda ya completó, leyendo la tabla de DynamoDB.
// =====================================================================
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { createHandler } from "../../../backend/funciones/acciones-de-hoy/handler.mjs";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const accionesDeHarold = createHandler();

export const handler = async (evento) => {
  // 1. Pedirle al código de Harold las 5 acciones del día
  const respuesta = await accionesDeHarold(evento);
  if (respuesta.statusCode !== 200) return respuesta; // si falló, se devuelve tal cual

  // 2. Leer qué acciones ya marcó la tienda (tabla pequeña: un Scan basta)
  const cuerpo = JSON.parse(respuesta.body);
  try {
    const hechas = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_HECHAS }));
    const idsHechos = new Set((hechas.Items ?? []).map((item) => item.id));

    // 3. Marcar cada acción: true si su id está en DynamoDB
    for (const accion of cuerpo.acciones) {
      accion.hecha = idsHechos.has(accion.id);
    }
  } catch (error) {
    // Si DynamoDB falla, igual mostramos las acciones (sin marcar) en vez de dar error
    console.error(JSON.stringify({ nivel: "error", evento: "leer_hechas_fallo", mensaje: error.message }));
  }

  return { ...respuesta, body: JSON.stringify(cuerpo) };
};