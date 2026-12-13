// =====================================================================
// solicitudes · Negocios que quieren usar VendeMás
// ---------------------------------------------------------------------
//   POST /solicitudes  (pública)   -> guarda una solicitud del formulario del inicio
//   GET  /solicitudes  (administrador) -> lista las solicitudes recibidas
// No es un registro: nadie obtiene acceso solo con enviarla. El equipo de
// VendeMás la revisa y crea la cuenta del nuevo negocio.
// Defensas contra abuso (la ruta es pública):
//   - valida cada campo y su tamaño
//   - "sitio_web" es un campo trampa invisible: si viene lleno, era un robot
//   - API Gateway limita a 10 peticiones por segundo
//   - cada solicitud se borra sola a los 60 días (TTL)
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TIPOS = ["tienda", "minimercado", "cadena", "otro"];
const SESENTA_DIAS = 60 * 24 * 60 * 60;

// Recorta y limpia un texto; devuelve "" si no viene
const texto = (valor: unknown, maximo: number) => String(valor ?? "").trim().slice(0, maximo);

// 1. Revisar los datos del formulario. Devuelve los errores por campo.
function validar(datos: Record<string, unknown>) {
  const solicitud = {
    nombre: texto(datos.nombre, 80),
    negocio: texto(datos.negocio, 100),
    tipo: texto(datos.tipo, 20),
    correo: texto(datos.correo, 120).toLowerCase(),
    sedes: Number(datos.sedes ?? 1),
    mensaje: texto(datos.mensaje, 500),
  };
  const errores: Record<string, string> = {};
  if (solicitud.nombre.length < 2) errores.nombre = "Escribe tu nombre";
  if (solicitud.negocio.length < 2) errores.negocio = "Escribe el nombre de tu negocio";
  if (!TIPOS.includes(solicitud.tipo)) errores.tipo = "Elige el tipo de negocio";
  if (!/^\S+@\S+\.\S+$/.test(solicitud.correo)) errores.correo = "Escribe un correo válido";
  if (!Number.isInteger(solicitud.sedes) || solicitud.sedes < 1 || solicitud.sedes > 500) errores.sedes = "Las sedes van de 1 a 500";
  return { solicitud, errores };
}

async function crear(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  let datos: Record<string, unknown>;
  try {
    datos = leerCuerpoJson(evento);
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }

  // Campo trampa: una persona no lo ve, un robot lo llena. Se responde "ok" sin guardar nada.
  if (texto(datos.sitio_web, 200)) return responder(201, { recibida: true });

  const { solicitud, errores } = validar(datos);
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });

  // 2. Guardar la solicitud (se borra sola a los 60 días)
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Item: {
      id: randomUUID(),
      ...solicitud,
      recibidaEn: new Date().toISOString(),
      expira: Math.floor(Date.now() / 1000) + SESENTA_DIAS,
    },
  }));
  // En el registro NO van datos personales: solo el tipo de negocio
  registrar("info", "solicitud_recibida", { tipo: solicitud.tipo, sedes: solicitud.sedes });
  return responder(201, { recibida: true });
}

async function listar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
  const resultado = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_SOLICITUDES, Limit: 200 }));
  const lista = (resultado.Items ?? [])
    .map(({ expira, ...resto }) => resto)
    .sort((a, b) => String(b.recibidaEn).localeCompare(String(a.recibidaEn)));
  return responder(200, { solicitudes: lista });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    return evento.requestContext.http.method === "POST" ? await crear(evento) : await listar(evento);
  } catch (error) {
    registrar("error", "solicitudes_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos procesar la solicitud. Intenta de nuevo.");
  }
};
