// =====================================================================
// acciones-de-hoy · GET /acciones
// ---------------------------------------------------------------------
// VERSIÓN INICIAL (Sharith): devuelve las acciones de ejemplo del
// contrato, pero marca como "hecha" las que la tienda ya completó
// (eso sí es real: lo lee de DynamoDB).
// Harold reemplaza el paso 1 con sus 5 consultas de Athena + la IA (H2, H3).
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import ejemplo from "../../../docs/ejemplos/acciones.json";
import { responder, responderError, registrar } from "../compartido/respuestas";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler: APIGatewayProxyHandlerV2 = async () => {
  const inicio = Date.now();
  try {
    // 1. Las acciones del día (por ahora, las del ejemplo del contrato)
    const respuesta = structuredClone(ejemplo);

    // 2. Cuáles ya marcó la tienda como hechas (tabla pequeña: un Scan basta)
    const hechas = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_HECHAS }));
    const idsHechos = new Set((hechas.Items ?? []).map((item) => item.id as string));
    for (const accion of respuesta.acciones) {
      accion.hecha = idsHechos.has(accion.id);
    }

    registrar("info", "acciones_generadas", { cantidad: respuesta.acciones.length, ms: Date.now() - inicio });
    return responder(200, respuesta);
  } catch (error) {
    registrar("error", "acciones_fallo", { mensaje: (error as Error).message, ms: Date.now() - inicio });
    return responderError(502, "No pudimos traer tus acciones de hoy. Intenta de nuevo en un momento.");
  }
};
