// =====================================================================
// solicitudes · Negocios que quieren usar VendeMás
// ---------------------------------------------------------------------
//   POST /solicitudes                 (pública)    guarda una solicitud del formulario del inicio
//   GET  /solicitudes                 (plataforma) lista las solicitudes recibidas
//   POST /solicitudes/{id}/aprobar    (plataforma) crea el negocio y a su administrador
//   POST /solicitudes/{id}/rechazar   (plataforma) la marca como rechazada
//   GET  /plataforma/negocios         (plataforma) los negocios que ya usan VendeMás
// "plataforma" = el equipo de VendeMás. Un administrador de un negocio NO ve
// las solicitudes de otros negocios (eso sería una fuga de datos).
// El equipo VendeMás tampoco ve las ventas de ningún negocio: solo los da de alta.
// Defensas contra abuso del POST público:
//   - valida cada campo y su tamaño, y exige aceptar los términos
//   - "sitio_web" es un campo trampa invisible: si viene lleno, era un robot
//   - API Gateway la limita a 1 petición por segundo
//   - cada solicitud se borra sola a los 60 días (TTL)
//   - el servidor revisa que el dominio del correo SÍ reciba correos (registro MX)
// Al llegar una solicitud nueva, el equipo VendeMás recibe un correo de aviso
// (tema SNS "TemaSolicitudes"). Si el aviso falla, la solicitud igual se guarda.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { randomBytes, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esPlataforma, subDelUsuario } from "../compartido/negocio";
import { CORREO_VALIDO, UsuarioYaExiste, crearMiembro } from "../compartido/usuarios";
import { dominioRecibeCorreos, esCorreoDePrueba } from "../compartido/correo";
import { VERSION_TERMINOS } from "../compartido/terminos"; // una sola fuente para toda la API

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sns = new SNSClient({});
const TIPOS = ["tienda", "minimercado", "cadena", "otro"];
const NOMBRE_TIPO: Record<string, string> = { tienda: "Tienda de barrio", minimercado: "Minimercado", cadena: "Cadena", otro: "Otro" };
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
  if (!CORREO_VALIDO.test(solicitud.correo)) errores.correo = "Escribe un correo válido";
  if (!Number.isInteger(solicitud.sedes) || solicitud.sedes < 1 || solicitud.sedes > 500) errores.sedes = "Las sedes van de 1 a 500";
  if (datos.acepta_terminos !== true) errores.acepta_terminos = "Debes aceptar los términos y la política de datos";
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

  // 2. ¿El dominio del correo recibe correos? (atrapa errores como "gmial.com")
  if (await dominioRecibeCorreos(solicitud.correo) === "no_recibe") {
    return responder(400, {
      error: "Revisa los campos marcados",
      errores: { correo: `El dominio "${solicitud.correo.split("@")[1]}" no recibe correos. ¿Lo escribiste bien?` },
    });
  }

  // 3. Guardar la solicitud (se borra sola a los 60 días), con la versión de términos que aceptó
  const id = randomUUID();
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Item: {
      id,
      ...solicitud,
      estado: "pendiente",
      acepto_terminos_version: VERSION_TERMINOS,
      recibidaEn: new Date().toISOString(),
      expira: Math.floor(Date.now() / 1000) + SESENTA_DIAS,
    },
  }));
  // En el registro NO van datos personales: solo el tipo de negocio
  registrar("info", "solicitud_recibida", { tipo: solicitud.tipo, sedes: solicitud.sedes });

  // 4. Avisar al equipo VendeMás por correo (las solicitudes de prueba ".example" no avisan)
  if (!esCorreoDePrueba(solicitud.correo)) await avisarSolicitudNueva(solicitud);
  return responder(201, { recibida: true });
}

// Manda el correo de aviso por SNS. Si falla, NO se pierde la solicitud: queda en la tabla
// y se ve en la pantalla "Negocios" de la plataforma; solo se anota el error en los logs.
async function avisarSolicitudNueva(solicitud: ReturnType<typeof validar>["solicitud"]) {
  if (!process.env.TEMA_SOLICITUDES) return;
  const lineas = [
    "Llegó una solicitud nueva para usar VendeMás.",
    "",
    `Negocio: ${solicitud.negocio}`,
    `Tipo: ${NOMBRE_TIPO[solicitud.tipo] ?? solicitud.tipo} · Sedes: ${solicitud.sedes}`,
    `Quién la envía: ${solicitud.nombre} (${solicitud.correo})`,
  ];
  if (solicitud.mensaje) lineas.push(`Mensaje: ${solicitud.mensaje}`);
  lineas.push("", "Para aprobarla o rechazarla, entra a VendeMás con tu cuenta de plataforma → Negocios.");
  try {
    await sns.send(new PublishCommand({
      TopicArn: process.env.TEMA_SOLICITUDES,
      // El asunto de SNS: sin saltos de línea y de máximo 100 letras
      Subject: `VendeMás: nueva solicitud de ${solicitud.negocio}`.replace(/\s+/g, " ").slice(0, 99),
      Message: lineas.join("\n"),
    }));
  } catch (error) {
    registrar("error", "aviso_solicitud_fallo", { motivo: (error as Error).name });
  }
}

async function listar(): Promise<APIGatewayProxyResultV2> {
  const resultado = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_SOLICITUDES, Limit: 200 }));
  const lista = (resultado.Items ?? [])
    .map(({ expira, ...resto }) => ({ estado: "pendiente", ...resto } as Record<string, unknown>))
    .sort((a, b) => String(b.recibidaEn).localeCompare(String(a.recibidaEn)));
  return responder(200, { solicitudes: lista });
}

// Un id de negocio nuevo: "n-" + 8 letras/números en minúscula (por ejemplo n-k3x9p2qa)
function nuevoIdNegocio(): string {
  const letras = "abcdefghijklmnopqrstuvwxyz0123456789";
  return `n-${[...randomBytes(8)].map((b) => letras[b % letras.length]).join("")}`;
}

async function aprobar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  // 1. La solicitud debe existir y estar pendiente
  const id = evento.pathParameters?.id ?? "";
  const solicitud = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_SOLICITUDES, Key: { id } }))).Item;
  if (!solicitud) return responderError(404, "Esa solicitud no existe");
  if (solicitud.estado && solicitud.estado !== "pendiente") return responderError(409, "Esa solicitud ya fue revisada");

  // 2. Crear al dueño en Cognito (le llega su clave temporal) y unirlo al negocio nuevo
  const negocioId = nuevoIdNegocio();
  const quien = subDelUsuario(evento);
  try {
    await crearMiembro({ correo: String(solicitud.correo), nombre: String(solicitud.nombre), rol: "administrador", negocioId, invitadoPor: quien });
  } catch (error) {
    if (error instanceof UsuarioYaExiste) return responderError(409, "Ya existe un usuario con ese correo");
    throw error;
  }

  // 3. El negocio (empieza VACÍO: sin productos, clientes ni ventas)
  const fecha = new Date().toISOString();
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_NEGOCIOS,
    Item: { negocio_id: negocioId, nombre: solicitud.negocio, tipo: solicitud.tipo, sedes: solicitud.sedes, estado: "activo", creadoEn: fecha, aprobadoPor: quien },
  }));

  // 4. Marcar la solicitud
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Key: { id },
    UpdateExpression: "SET estado = :estado, negocio_id = :negocio, revisadaEn = :fecha",
    ExpressionAttributeValues: { ":estado": "aprobada", ":negocio": negocioId, ":fecha": fecha },
  }));
  registrar("info", "negocio_aprobado", { negocio: negocioId, tipo: solicitud.tipo });
  return responder(201, { aprobada: true, negocio_id: negocioId, aviso: "Al dueño le llegará un correo con su clave temporal." });
}

async function rechazar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const id = evento.pathParameters?.id ?? "";
  const solicitud = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_SOLICITUDES, Key: { id } }))).Item;
  if (!solicitud) return responderError(404, "Esa solicitud no existe");
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Key: { id },
    UpdateExpression: "SET estado = :estado, revisadaEn = :fecha",
    ExpressionAttributeValues: { ":estado": "rechazada", ":fecha": new Date().toISOString() },
  }));
  return responder(200, { rechazada: true });
}

async function negocios(): Promise<APIGatewayProxyResultV2> {
  const resultado = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_NEGOCIOS, Limit: 200 }));
  const lista = (resultado.Items ?? []).sort((a, b) => String(b.creadoEn).localeCompare(String(a.creadoEn)));
  return responder(200, { negocios: lista });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    if (evento.routeKey === "POST /solicitudes") return await crear(evento);
    // Todo lo demás es SOLO del equipo VendeMás
    if (!esPlataforma(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
    switch (evento.routeKey) {
      case "GET /solicitudes": return await listar();
      case "POST /solicitudes/{id}/aprobar": return await aprobar(evento);
      case "POST /solicitudes/{id}/rechazar": return await rechazar(evento);
      case "GET /plataforma/negocios": return await negocios();
      default: return responderError(404, "Ruta no encontrada");
    }
  } catch (error) {
    registrar("error", "solicitudes_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos procesar la solicitud. Intenta de nuevo.");
  }
};
