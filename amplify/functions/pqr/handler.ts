// =====================================================================
// pqr · Peticiones, Quejas y Reclamos (reportar problemas de la página)
// ---------------------------------------------------------------------
//   POST /pqr                       (dueño o empleado) envía una PQR desde la app
//   POST /pqr/publica               (visitante, sin cuenta) envía una PQR desde el inicio
//   GET  /pqr/mias                  (dueño o empleado) las PQR que yo envié
//   POST /pqr/consulta              (visitante) estado de una PQR con { radicado, correo }
//                                   (POST y no GET: el correo no debe ir en la URL, que queda en registros)
//   GET  /pqr                       (Admin VendeMás) todas las PQR, con enlace a la captura
//   GET  /pqr/resumen               (Admin VendeMás) solo los contadores: para el aviso del menú
// El Admin VendeMás NO envía PQR: las RECIBE (correo por SNS + contador en su menú) y las atiende.
//   POST /pqr/{radicado}/estado     (Admin VendeMás) cambia el estado y escribe la respuesta
//
// Cada PQR recibe un RADICADO (PQR-20261213-AB12) y una fecha límite de
// 15 días hábiles (Ley 1755 de 2015). La captura de pantalla es opcional:
// se guarda en S3 (carpeta pqr/, nunca pública) y el Admin la ve con un
// enlace temporal de 15 minutos.
// Al llegar una PQR, el equipo VendeMás recibe un correo (SNS).
// La demo pública responde pero NO guarda (como el resto de la demo).
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { randomBytes } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdminDemo, esPlataforma, negocioDelUsuario, nombreDelNegocio, subDelUsuario, TEXTO_OCULTO } from "../compartido/negocio";
import { CORREO_VALIDO } from "../compartido/usuarios";
import { dominioRecibeCorreos, esCorreoDePrueba } from "../compartido/correo";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3 = new S3Client({});
const sns = new SNSClient({});
const TABLA = () => process.env.TABLA_PQR;

export const TIPOS: Record<string, string> = {
  peticion: "Petición", queja: "Queja", reclamo: "Reclamo", sugerencia: "Sugerencia", falla: "Falla técnica",
};
export const MODULOS = [
  "inicio", "caja", "acciones", "asistente", "clientes", "inventario", "productos", "cargar_datos",
  "conectar_caja", "mi_negocio", "equipo", "entrar", "pagina_publica", "otro",
];
const ESTADOS = ["recibida", "en_revision", "resuelta"];
const MAXIMO_CAPTURA = 2 * 1024 * 1024; // 2 MB
const texto = (valor: unknown, maximo: number) => String(valor ?? "").trim().slice(0, maximo);

// ---------- Utilidades ----------

// Radicado: PQR + fecha de Colombia + 4 letras/números al azar (sin 0/O ni 1/I para no confundir)
function nuevoRadicado(): string {
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()).replaceAll("-", "");
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `PQR-${fecha}-${[...randomBytes(4)].map((b) => letras[b % letras.length]).join("")}`;
}

// 15 días hábiles (lunes a viernes) desde hoy. No descuenta festivos: es un plazo de referencia.
export function fechaLimite(desde = new Date(), dias = 15): string {
  const fecha = new Date(desde);
  let contados = 0;
  while (contados < dias) {
    fecha.setUTCDate(fecha.getUTCDate() + 1);
    const dia = fecha.getUTCDay();
    if (dia !== 0 && dia !== 6) contados++;
  }
  return fecha.toISOString().slice(0, 10);
}

// La captura llega en base64. Se revisan los primeros bytes: así nadie sube otra cosa con nombre de imagen.
function leerCaptura(valor: unknown): { bytes: Buffer; tipo: string; extension: string } | null {
  if (!valor) return null;
  const base64 = String((valor as { base64?: unknown }).base64 ?? "").replace(/^data:[^;]+;base64,/, "");
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length) return null;
  if (bytes.length > MAXIMO_CAPTURA) throw new ErrorPqr("La captura pesa más de 2 MB");
  if (bytes.subarray(0, 4).toString("hex") === "89504e47") return { bytes, tipo: "image/png", extension: "png" };
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return { bytes, tipo: "image/jpeg", extension: "jpg" };
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") return { bytes, tipo: "image/webp", extension: "webp" };
  throw new ErrorPqr("La captura debe ser una imagen PNG, JPG o WEBP");
}

class ErrorPqr extends Error {}

// Lo común a las dos formas de enviar: tipo, módulo y descripción
function validarComun(datos: Record<string, unknown>) {
  const pqr = { tipo: texto(datos.tipo, 20), modulo: texto(datos.modulo, 30), descripcion: texto(datos.descripcion, 2000) };
  const errores: Record<string, string> = {};
  if (!TIPOS[pqr.tipo]) errores.tipo = "Elige el tipo";
  if (!MODULOS.includes(pqr.modulo)) errores.modulo = "Elige dónde pasó";
  if (pqr.descripcion.length < 15) errores.descripcion = "Cuéntanos qué pasó (mínimo 15 letras)";
  return { pqr, errores };
}

// Guardar la PQR (y su captura) y avisar al equipo por correo
async function guardar(item: Record<string, unknown>, captura: ReturnType<typeof leerCaptura>) {
  if (captura) {
    const llave = `pqr/${item.radicado}.${captura.extension}`;
    await s3.send(new PutObjectCommand({ Bucket: process.env.BUCKET_DATOS, Key: llave, Body: captura.bytes, ContentType: captura.tipo }));
    item.captura = llave;
  }
  await dynamo.send(new PutCommand({ TableName: TABLA(), Item: item, ConditionExpression: "attribute_not_exists(radicado)" }));
  registrar("info", "pqr_recibida", { radicado: item.radicado, tipo: item.tipo, modulo: item.modulo, origen: item.origen });

  // Aviso al equipo VendeMás (si falla, la PQR igual queda guardada)
  if (process.env.TEMA_AVISOS && !esCorreoDePrueba(String(item.correo ?? ""))) {
    await sns.send(new PublishCommand({
      TopicArn: process.env.TEMA_AVISOS,
      Subject: `VendeMás: ${TIPOS[String(item.tipo)]} ${item.radicado}`.slice(0, 99),
      // SNS solo envía texto plano: bloques con títulos para leerlo de un vistazo
      Message: [
        "VENDEMÁS · Consola del Admin",
        "────────────────────────────",
        `📩 PQR NUEVA · ${TIPOS[String(item.tipo)]} · ${item.radicado}`,
        `   Responder antes de: ${item.fecha_limite}`,
        "────────────────────────────",
        "",
        "QUIÉN LA ENVÍA",
        `  ${item.nombre || "(sin nombre)"} · ${item.correo || "sin correo"}`,
        `  ${item.negocio_nombre || "Visitante sin cuenta"}`,
        "",
        `DÓNDE PASÓ: ${String(item.modulo).replace(/_/g, " ")}`,
        "",
        "QUÉ DICE",
        `  "${String(item.descripcion)}"`,
        "",
        "────────────────────────────",
        "Atiéndela en PQR:",
        "https://main.d2i5vkwjn22ek7.amplifyapp.com/app/pqr-admin",
      ].join("\n"),
    })).catch((error) => registrar("error", "pqr_aviso_fallo", { motivo: (error as Error).name }));
  }
}

// Lo que ve quien envió la PQR (sin datos internos)
const paraAutor = (p: Record<string, unknown>) => ({
  radicado: p.radicado, tipo: p.tipo, modulo: p.modulo, descripcion: p.descripcion, estado: p.estado,
  creada: p.creada, fecha_limite: p.fecha_limite, respuesta: p.respuesta ?? "", respondida: p.respondida ?? null,
});

// ---------- POST /pqr (dueño o empleado) ----------
async function crearDesdeApp(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");
  const datos = leerCuerpoJson(evento);
  const { pqr, errores } = validarComun(datos);
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });
  const captura = leerCaptura(datos.captura);

  const radicado = nuevoRadicado();
  const creada = new Date().toISOString();
  const item = {
    radicado, ...pqr, estado: "recibida", origen: "app", creada, fecha_limite: fechaLimite(),
    autor_sub: miembro.sub, correo: miembro.correo, nombre: "", rol: miembro.rol,
    negocio_id: miembro.negocioId, negocio_nombre: await nombreDelNegocio(miembro.negocioId),
  };
  if (miembro.esDemo) {
    return responder(201, { ...paraAutor(item), modo_demo: true, aviso: "Modo demo: la PQR no se guarda. En tu negocio real le llega al equipo VendeMás." });
  }
  await guardar(item, captura);
  return responder(201, paraAutor(item));
}

// ---------- POST /pqr/publica (visitante sin cuenta) ----------
async function crearPublica(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const datos = leerCuerpoJson(evento);
  if (texto(datos.sitio_web, 200)) return responder(201, { radicado: nuevoRadicado(), estado: "recibida" }); // campo trampa: era un robot

  const { pqr, errores } = validarComun(datos);
  const nombre = texto(datos.nombre, 80);
  const correo = texto(datos.correo, 120).toLowerCase();
  if (nombre.length < 2) errores.nombre = "Escribe tu nombre";
  if (!CORREO_VALIDO.test(correo)) errores.correo = "Escribe un correo válido";
  else if (await dominioRecibeCorreos(correo) === "no_recibe") errores.correo = `El dominio "${correo.split("@")[1]}" no recibe correos. ¿Lo escribiste bien?`;
  if (datos.acepta_terminos !== true) errores.acepta_terminos = "Debes aceptar la política de tratamiento de datos";
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });
  const captura = leerCaptura(datos.captura);

  const item = {
    radicado: nuevoRadicado(), ...pqr, estado: "recibida", origen: "publica", creada: new Date().toISOString(),
    fecha_limite: fechaLimite(), nombre, correo, autor_sub: "publico", negocio_id: "", negocio_nombre: "",
  };
  await guardar(item, captura);
  return responder(201, paraAutor(item));
}

// ---------- GET /pqr/mias ----------
async function misPqr(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");
  if (miembro.esDemo) return responder(200, { pqr: [], modo_demo: true });
  const resultado = await dynamo.send(new QueryCommand({
    TableName: TABLA(), IndexName: "porAutor",
    KeyConditionExpression: "autor_sub = :s", ExpressionAttributeValues: { ":s": subDelUsuario(evento) },
    ScanIndexForward: false, Limit: 50,
  }));
  return responder(200, { pqr: (resultado.Items ?? []).map(paraAutor) });
}

// ---------- POST /pqr/consulta { radicado, correo } (visitante) ----------
async function consultar(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const datos = leerCuerpoJson(evento);
  const radicado = texto(datos.radicado, 30).toUpperCase();
  const correo = texto(datos.correo, 120).toLowerCase();
  // El mismo mensaje si no existe o si el correo no coincide: así nadie adivina radicados ajenos
  const noEncontrada = () => responderError(404, "No encontramos una PQR con ese radicado y ese correo");
  if (!/^PQR-\d{8}-[A-Z0-9]{4}$/.test(radicado) || !correo) return noEncontrada();
  const pqr = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { radicado } }))).Item;
  if (!pqr || String(pqr.correo).toLowerCase() !== correo) return noEncontrada();
  return responder(200, paraAutor(pqr));
}

// ---------- GET /pqr (Admin VendeMás) ----------
async function listarTodas(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const demo = esAdminDemo(evento);
  const filas: Record<string, unknown>[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await dynamo.send(new ScanCommand({ TableName: TABLA(), ExclusiveStartKey: desde }));
    filas.push(...(pagina.Items ?? []));
    desde = pagina.LastEvaluatedKey;
  } while (desde && filas.length < 500);
  filas.sort((a, b) => String(b.creada).localeCompare(String(a.creada)));
  // Enlace temporal (15 min) para ver la captura: el archivo nunca es público
  const lista = await Promise.all(filas.map(async (p) => (demo && p.demo !== true ? {
    // La cuenta demo del jurado ve que la PQR existe, pero no quién la envió ni qué dice
    ...p, nombre: TEXTO_OCULTO, correo: TEXTO_OCULTO, descripcion: TEXTO_OCULTO, respuesta: p.respuesta ? TEXTO_OCULTO : "", captura_url: null,
  } : {
    ...p,
    captura_url: p.captura
      ? await getSignedUrl(s3, new GetObjectCommand({ Bucket: process.env.BUCKET_DATOS, Key: String(p.captura) }), { expiresIn: 900 })
      : null,
  })));
  return responder(200, { pqr: lista });
}

// ---------- GET /pqr/resumen (Admin VendeMás) ----------
// Liviano: solo lee el estado y la fecha límite de cada PQR (sin textos ni capturas)
async function resumen() {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  const cuenta = { recibidas: 0, en_revision: 0, resueltas: 0, vencidas: 0 };
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await dynamo.send(new ScanCommand({
      TableName: TABLA(), ProjectionExpression: "estado, fecha_limite", ExclusiveStartKey: desde,
    }));
    for (const p of pagina.Items ?? []) {
      if (p.estado === "recibida") cuenta.recibidas++;
      else if (p.estado === "en_revision") cuenta.en_revision++;
      else cuenta.resueltas++;
      if (p.estado !== "resuelta" && String(p.fecha_limite) < hoy) cuenta.vencidas++;
    }
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return responder(200, { ...cuenta, por_atender: cuenta.recibidas + cuenta.en_revision });
}

// ---------- POST /pqr/{radicado}/estado (Admin VendeMás) ----------
async function cambiarEstado(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const radicado = texto(evento.pathParameters?.radicado, 30).toUpperCase();
  const datos = leerCuerpoJson(evento);
  const estado = texto(datos.estado, 20);
  const respuesta = texto(datos.respuesta, 1500);
  if (!ESTADOS.includes(estado)) return responderError(400, "El estado debe ser recibida, en_revision o resuelta");
  if (esAdminDemo(evento)) {
    const pqr = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { radicado } }))).Item;
    if (!pqr) return responderError(404, "Esa PQR no existe");
    if (pqr.demo !== true) return responderError(403, "La cuenta demo solo puede responder PQR de ejemplo. Las reales las atiende el equipo VendeMás.");
  }
  if (estado === "resuelta" && respuesta.length < 10) return responder(400, { error: "Revisa los campos marcados", errores: { respuesta: "Escribe la respuesta para quien envió la PQR" } });
  try {
    const r = await dynamo.send(new UpdateCommand({
      TableName: TABLA(), Key: { radicado },
      UpdateExpression: "SET estado = :e, respuesta = :r, actualizada = :a, atendida_por = :p" + (estado === "resuelta" ? ", respondida = :a" : ""),
      ConditionExpression: "attribute_exists(radicado)",
      ExpressionAttributeValues: {
        ":e": estado, ":r": respuesta, ":a": new Date().toISOString(),
        ":p": String(evento.requestContext?.authorizer?.jwt?.claims?.email ?? ""),
      },
      ReturnValues: "ALL_NEW",
    }));
    registrar("info", "pqr_estado", { radicado, estado });
    return responder(200, r.Attributes);
  } catch (error) {
    if ((error as Error).name === "ConditionalCheckFailedException") return responderError(404, "Esa PQR no existe");
    throw error;
  }
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    switch (evento.routeKey) {
      // 1. Sin cuenta (las protege el límite de peticiones de API Gateway)
      case "POST /pqr/publica": return await crearPublica(evento);
      case "POST /pqr/consulta": return await consultar(evento);
      // 2. Dueño o empleado
      case "POST /pqr": return await crearDesdeApp(evento);
      case "GET /pqr/mias": return await misPqr(evento);
      // 3. Solo el Admin VendeMás
      case "GET /pqr":
        if (!esPlataforma(evento)) return responderError(403, "Solo el equipo VendeMás ve todas las PQR");
        return await listarTodas(evento);
      case "GET /pqr/resumen":
        if (!esPlataforma(evento)) return responderError(403, "Solo el equipo VendeMás ve el resumen de PQR");
        return await resumen();
      case "POST /pqr/{radicado}/estado":
        if (!esPlataforma(evento)) return responderError(403, "Solo el equipo VendeMás atiende las PQR");
        return await cambiarEstado(evento);
      default: return responderError(404, "Ruta no encontrada");
    }
  } catch (error) {
    if (error instanceof ErrorPqr) return responderError(400, error.message);
    if (error instanceof SyntaxError || (error as Error).message === "no es un objeto") return responderError(400, "El cuerpo debe ser JSON");
    registrar("error", "pqr_fallo", { ruta: evento.routeKey, mensaje: (error as Error).message });
    return responderError(502, "No pudimos completar la operación. Intenta de nuevo.");
  }
};
