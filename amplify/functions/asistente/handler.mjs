// =====================================================================
// asistente · Lambda del asistente de WhatsApp (varias rutas, una Lambda)
// ---------------------------------------------------------------------
//   POST /asistente/responder   (con sesión)   simulador: responde un mensaje
//   GET  /asistente/estadisticas (con sesión)  % que respondió solo, tiempos, temas
//   GET  /negocio               (con sesión)   datos del negocio que usa el asistente
//   PUT  /negocio               (administrador) guardarlos
//   GET  /webhook/whatsapp      (pública)      verificación de Meta (WhatsApp Business)
//   POST /webhook/whatsapp      (pública)      mensajes reales de WhatsApp
// Todo es POR NEGOCIO: cada uno tiene su configuración, sus productos y su historial.
// El webhook queda LISTO pero NO está probado con una cuenta real de Meta:
// sin las variables WHATSAPP_* solo registra lo que llega en CloudWatch.
// El número de WhatsApp conectado atiende al negocio WHATSAPP_NEGOCIO (por defecto, la demo).
// =====================================================================

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { esAdministrador } from "../compartido/roles";
import { negocioDelUsuario } from "../compartido/negocio";
import { responderMensaje } from "./agente.mjs";
import { guardarNegocio, leerNegocio, validarNegocio } from "./negocio.mjs";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const SIETE_DIAS = 7 * 24 * 60 * 60;

const json = (codigo, cuerpo) => ({
  statusCode: codigo,
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(cuerpo),
});
const registrar = (nivel, evento, datos = {}) => console[nivel === "error" ? "error" : "log"](JSON.stringify({ nivel, evento, ...datos }));

function cuerpoComoTexto(evento) {
  if (!evento.body) return "";
  return evento.isBase64Encoded ? Buffer.from(evento.body, "base64").toString("utf8") : evento.body;
}
function cuerpoJson(evento) {
  const texto = cuerpoComoTexto(evento).trim();
  return texto ? JSON.parse(texto) : {};
}

// Responde y guarda en el historial SOLO datos sin privacidad (nunca el texto del cliente)
async function atender(mensaje, canal, negocioId) {
  const inicio = Date.now();
  const resultado = await responderMensaje(mensaje, negocioId);
  const ms = Date.now() - inicio;
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_HISTORIAL,
    Item: {
      id: randomUUID(), negocio: negocioId, fecha: new Date().toISOString(), canal, ms,
      intencion: resultado.intencion, decision: resultado.decision,
      expira: Math.floor(Date.now() / 1000) + SIETE_DIAS, // se borra sola a los 7 días
    },
  }));
  registrar("info", "asistente_respuesta", { canal, intencion: resultado.intencion, decision: resultado.decision, ms });
  return { ...resultado, ms };
}

// ---------- Rutas ----------

async function responder(evento, miembro) {
  let mensaje;
  try {
    mensaje = String(cuerpoJson(evento).mensaje ?? "").trim();
  } catch {
    return json(400, { error: "El cuerpo debe ser JSON" });
  }
  if (!mensaje) return json(400, { error: "Escribe un mensaje" });
  if (mensaje.length > 500) return json(400, { error: "El mensaje es muy largo (máx. 500 caracteres)" });
  return json(200, await atender(mensaje, "simulador", miembro.negocioId));
}

async function estadisticas(miembro) {
  // Solo el historial de ESTE negocio
  const resultado = await dynamo.send(new ScanCommand({
    TableName: process.env.TABLA_HISTORIAL,
    FilterExpression: "negocio = :negocio",
    ExpressionAttributeValues: { ":negocio": miembro.negocioId },
  }));
  const items = resultado.Items ?? [];
  const solos = items.filter((i) => i.decision === "respondio_solo");
  const temas = {};
  for (const item of items) temas[item.intencion] = (temas[item.intencion] ?? 0) + 1;
  return json(200, {
    total: items.length,
    respondidos_solos: solos.length,
    porcentaje_solos: items.length ? Math.round((solos.length / items.length) * 100) : null,
    ms_promedio: solos.length ? Math.round(solos.reduce((suma, i) => suma + Number(i.ms), 0) / solos.length) : null,
    temas: Object.entries(temas).sort((a, b) => b[1] - a[1]).map(([intencion, cantidad]) => ({ intencion, cantidad })),
  });
}

async function guardarConfig(evento, miembro) {
  if (!esAdministrador(evento)) return json(403, { error: "Tu rol no tiene acceso a esta acción" });
  let datos;
  try {
    datos = cuerpoJson(evento);
  } catch {
    return json(400, { error: "El cuerpo debe ser JSON" });
  }
  const { negocio, errores } = validarNegocio(datos);
  if (Object.keys(errores).length) return json(400, { error: "Revisa los campos marcados", errores });
  // Modo demo: se valida igual, pero NO se guarda (si no, cualquier visitante cambiaría lo que ven los demás)
  if (miembro.esDemo) {
    return json(200, { ...negocio, es_ejemplo: false, modo_demo: true, aviso: "Modo demo: tus cambios se ven en esta pantalla, pero no se guardan para los demás visitantes." });
  }
  await guardarNegocio(miembro.negocioId, negocio);
  registrar("info", "negocio_guardado", { preguntas: negocio.preguntas_frecuentes.length });
  return json(200, { ...negocio, es_ejemplo: false, configurado: true });
}

// Meta llama aquí una vez para comprobar que el webhook es nuestro
function verificarWebhook(evento) {
  const p = evento.queryStringParameters ?? {};
  const tokenEsperado = process.env.WHATSAPP_VERIFY_TOKEN;
  if (tokenEsperado && p["hub.mode"] === "subscribe" && p["hub.verify_token"] === tokenEsperado) {
    return { statusCode: 200, headers: { "Content-Type": "text/plain" }, body: String(p["hub.challenge"] ?? "") };
  }
  return json(403, { error: "Verificación inválida" });
}

// Firma de Meta: prueba que el mensaje lo mandó WhatsApp y no un impostor
function firmaValida(evento) {
  const secreto = process.env.WHATSAPP_APP_SECRET;
  if (!secreto) return false;
  const recibida = String(evento.headers?.["x-hub-signature-256"] ?? "");
  const esperada = `sha256=${createHmac("sha256", secreto).update(cuerpoComoTexto(evento)).digest("hex")}`;
  return recibida.length === esperada.length && timingSafeEqual(Buffer.from(recibida), Buffer.from(esperada));
}

async function recibirWebhook(evento) {
  if (!firmaValida(evento)) {
    registrar("warn", "webhook_sin_firma_valida");
    return json(401, { error: "Firma inválida o webhook sin configurar" });
  }
  const datos = cuerpoJson(evento);
  const mensajes = datos.entry?.[0]?.changes?.[0]?.value?.messages ?? [];
  for (const m of mensajes.filter((x) => x.type === "text").slice(0, 5)) {
    const resultado = await atender(m.text.body, "whatsapp", process.env.WHATSAPP_NEGOCIO || "demo");
    if (resultado.decision === "respondio_solo") {
      // Responder por la API de WhatsApp (Graph API de Meta)
      await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: m.from, type: "text", text: { body: resultado.respuesta } }),
      });
    }
    // Si pasa a persona, en producción se avisaría al negocio (por ahora queda en el historial y en CloudWatch)
  }
  return json(200, { recibido: true }); // Meta espera un 200 rápido
}

export const handler = async (evento) => {
  try {
    // 1. Las rutas de WhatsApp no tienen login (Meta las protege con su firma)
    if (evento.routeKey === "GET /webhook/whatsapp") return verificarWebhook(evento);
    if (evento.routeKey === "POST /webhook/whatsapp") return await recibirWebhook(evento);

    // 2. Las demás: ¿de qué negocio es quien pregunta?
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return json(403, { error: "Tu usuario no pertenece a ningún negocio" });
    switch (evento.routeKey) {
      case "POST /asistente/responder": return await responder(evento, miembro);
      case "GET /asistente/estadisticas": return await estadisticas(miembro);
      case "GET /negocio": return json(200, { ...await leerNegocio(miembro.negocioId), es_demo: miembro.esDemo });
      case "PUT /negocio": return await guardarConfig(evento, miembro);
      default: return json(404, { error: "Ruta no encontrada" });
    }
  } catch (error) {
    registrar("error", "asistente_fallo", { ruta: evento.routeKey, mensaje: error.message });
    return json(502, { error: "El asistente no pudo responder. Intenta de nuevo." });
  }
};
