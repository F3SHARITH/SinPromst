// =====================================================================
// marcar-hecha · POST /acciones/{id}/hecha  (tarea T5)
// ---------------------------------------------------------------------
// Guarda en DynamoDB que la tienda ya hizo una acción.
// Es la "persistencia" que pidió la profe en la Clase 8: aunque la
// Lambda se apague, el dato queda guardado.
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ID_VALIDO = /^a[0-9]{1,2}$/; // los id del contrato: "a1", "a2", …

export const handler: APIGatewayProxyHandlerV2 = async (evento) => {
  // 1. Leer y validar el id que viene en la ruta
  const id = evento.pathParameters?.id ?? "";
  if (!ID_VALIDO.test(id)) return responderError(404, "Esa acción no existe");

  // 2. Leer la nota opcional (máximo 200 caracteres). Sin cuerpo también vale.
  let nota = "";
  try {
    nota = String(leerCuerpoJson(evento).nota ?? "").slice(0, 200);
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }

  // 3. Guardar en DynamoDB. La clave lleva el DÍA ("2026-12-13#a1"): las acciones cambian cada día,
  //    así el "a1" de mañana no aparece hecho por error. Se borra sola a los 2 días (TTL "expira").
  const fecha = new Date().toISOString();
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  try {
    await dynamo.send(new PutCommand({
      TableName: process.env.TABLA_HECHAS,
      Item: { id: `${dia}#${id}`, hecha: true, fecha, nota, expira: Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60 },
    }));
  } catch (error) {
    registrar("error", "marcar_hecha_fallo", { id, mensaje: (error as Error).message });
    return responderError(502, "No pudimos guardar el cambio. Intenta de nuevo.");
  }

  registrar("info", "accion_hecha", { id });
  return responder(200, { id, hecha: true, fecha });
};
