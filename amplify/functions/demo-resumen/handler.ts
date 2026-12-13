// =====================================================================
// demo-resumen · GET /demo/resumen   (pública, sin login)
// ---------------------------------------------------------------------
// El inicio público muestra "En la tienda de demo hay $X en juego hoy".
// Esta ruta SOLO LEE la última caché de acciones: nunca dispara Athena
// ni la IA, así que un visitante no puede generar gastos.
// Devuelve un resumen sin los mensajes de WhatsApp.
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar } from "../compartido/respuestas";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

type Accion = { id: string; tipo: string; titulo: string; plata_en_juego: number };

export const handler: APIGatewayProxyHandlerV2 = async () => {
  try {
    // 1. Leer la última caché que dejó GET /acciones
    const guardado = await dynamo.send(new GetCommand({
      TableName: process.env.TABLA_CACHE,
      Key: { clave: "demo#acciones#ultima" }, // SOLO el negocio de demo: nunca datos de un negocio real
    }));
    const datos = guardado.Item?.datos;
    if (!datos) return responderError(404, "Todavía no hay acciones calculadas para la demo");

    // 2. Quedarse solo con lo necesario para el inicio
    const acciones = (datos.acciones as Accion[]).map(({ id, tipo, titulo, plata_en_juego }) => ({
      id, tipo, titulo, plata_en_juego,
    }));
    registrar("info", "demo_resumen", { acciones: acciones.length });
    return responder(200, {
      negocio: datos.negocio,
      total_plata_en_juego: datos.total_plata_en_juego,
      calculado_en: guardado.Item?.calculadoEn,
      acciones,
    });
  } catch (error) {
    registrar("error", "demo_resumen_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos traer el resumen de la demo");
  }
};
