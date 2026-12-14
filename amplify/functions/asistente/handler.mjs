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

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, ScanCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SSMClient, GetParameterCommand, PutParameterCommand, DeleteParameterCommand } from "@aws-sdk/client-ssm";
import { esAdministrador, gruposDelUsuario, GRUPO_COLABORADOR } from "../compartido/roles";
import { negocioDelUsuario } from "../compartido/negocio";
import { responderMensaje } from "./agente.mjs";
import { guardarNegocio, leerNegocio, validarNegocio } from "./negocio.mjs";
import { estaActivo, leerTabla } from "../compartido/archivos-negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ssm = new SSMClient({});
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
  registrar("info", "negocio_guardado", { preguntas: negocio.preguntas_frecuentes.length, respuestas_personalizadas: negocio.respuestas_personalizadas.length });
  return json(200, { ...negocio, es_ejemplo: false, configurado: true });
}

async function leerNegocioConTelegram(miembro) {
  const negocio = await leerNegocio(miembro.negocioId);
  const telegram = await configuracionTelegram(miembro.negocioId);
  const username = String(telegram?.bot?.username ?? "").trim().replace(/^@/, "");
  return json(200, { ...negocio, telegram_bot: username ? `@${username}` : null, es_demo: miembro.esDemo });
}

const parametroTelegram = (negocioId) => `/vendemas/telegram/${negocioId}`;
async function configuracionTelegram(negocioId) {
  try {
    const r = await ssm.send(new GetParameterCommand({ Name: parametroTelegram(negocioId), WithDecryption: true }));
    return JSON.parse(r.Parameter?.Value ?? "{}");
  } catch (e) {
    if (e.name === "ParameterNotFound") return null;
    throw e;
  }
}
async function telegramApi(token, metodo, datos) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
  });
  const resultado = await r.json();
  if (!r.ok || !resultado.ok) throw new Error(resultado.description || `Telegram ${metodo} falló`);
  return resultado.result;
}

async function gestionarTelegram(evento, miembro) {
  if (!esAdministrador(evento)) return json(403, { error: "Solo un administrador puede gestionar el bot" });
  const metodo = evento.requestContext?.http?.method;
  if (metodo === "GET") {
    const c = await configuracionTelegram(miembro.negocioId);
    return json(200, { conectado: Boolean(c), bot: c?.bot ?? null });
  }
  // La cuenta demo es pública: nadie puede conectar su bot ni quitar el de la demo
  if (miembro.esDemo) {
    return json(200, { modo_demo: true, aviso: "Modo demo: aquí no se conecta ni se desconecta ningún bot. En tu negocio real sí puedes conectar el tuyo." });
  }
  if (metodo === "DELETE") {
    const c = await configuracionTelegram(miembro.negocioId);
    if (c?.token) await telegramApi(c.token, "deleteWebhook", { drop_pending_updates: true }).catch(() => {});
    await ssm.send(new DeleteParameterCommand({ Name: parametroTelegram(miembro.negocioId) })).catch((e) => { if (e.name !== "ParameterNotFound") throw e; });
    return json(200, { conectado: false });
  }
  let token;
  try { token = String(cuerpoJson(evento).token ?? "").trim(); } catch { return json(400, { error: "El cuerpo debe ser JSON" }); }
  if (!/^[0-9]{6,}:[A-Za-z0-9_-]{20,}$/.test(token)) return json(400, { error: "El token de BotFather no tiene un formato válido" });
  let bot;
  try { bot = await telegramApi(token, "getMe", {}); } catch { return json(400, { error: "Telegram no reconoció el token. Revísalo e intenta de nuevo." }); }
  const secret = randomBytes(32).toString("hex");
  const cfg = { token, secret, bot: { id: bot.id, username: bot.username, first_name: bot.first_name } };
  await ssm.send(new PutParameterCommand({ Name: parametroTelegram(miembro.negocioId), Type: "SecureString", Value: JSON.stringify(cfg), Overwrite: true }));
  try {
    await telegramApi(token, "setWebhook", {
      // La dirección de NUESTRA API sale de la misma petición (así no depende de una variable)
      url: `https://${evento.requestContext.domainName}/webhook/telegram/${miembro.negocioId}`,
      secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true,
    });
  } catch (e) {
    await ssm.send(new DeleteParameterCommand({ Name: parametroTelegram(miembro.negocioId) }));
    throw e;
  }
  registrar("info", "telegram_conectado", { negocio: miembro.negocioId, bot: bot.username });
  return json(200, { conectado: true, bot: cfg.bot });
}

const sinAcentos = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const inventarioDisponible = (p) => Number(p.inventario_actual) > 0;
async function enviarTelegram(token, chatId, texto) {
  return telegramApi(token, "sendMessage", { chat_id: chatId, text: texto });
}
async function pedidoTelegram(evento, miembro) {
  if (!esAdministrador(evento) && !gruposDelUsuario(evento).includes(GRUPO_COLABORADOR)) {
    return json(403, { error: "Tu rol no tiene acceso a los pedidos" });
  }
  const resultado = await dynamo.send(new QueryCommand({
    TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
    KeyConditionExpression: "negocio = :n AND begins_with(orden, :p)",
    ExpressionAttributeValues: { ":n": miembro.negocioId, ":p": "pedido#" },
    ScanIndexForward: false, Limit: 100,
  }));
  // El chat_id de Telegram no sale del servidor; los pedidos van del más nuevo al más viejo
  const pedidos = (resultado.Items ?? [])
    .map(({ chat_id, ...pedido }) => pedido)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return json(200, { pedidos });
}
async function cambiarEstadoPedido(evento, miembro) {
  if (!esAdministrador(evento)) return json(403, { error: "Solo un administrador puede gestionar pedidos" });
  let estado;
  try { estado = String(cuerpoJson(evento).estado ?? ""); } catch { return json(400, { error: "El cuerpo debe ser JSON" }); }
  if (!["confirmado", "rechazado", "atendido"].includes(estado)) return json(400, { error: "Estado no válido" });
  const id = evento.pathParameters?.id;
  if (!id) return json(400, { error: "Falta el pedido" });
  try {
    const r = await dynamo.send(new UpdateCommand({
      TableName: process.env.TABLA_PEDIDOS_TELEGRAM, Key: { negocio: miembro.negocioId, orden: `pedido#${id}` },
      UpdateExpression: "SET #estado = :e, actualizado = :a", ConditionExpression: "attribute_exists(id)",
      ExpressionAttributeNames: { "#estado": "estado" }, ExpressionAttributeValues: { ":e": estado, ":a": new Date().toISOString() }, ReturnValues: "ALL_NEW",
    }));
    if (r.Attributes?.chat_id) {
      const cfg = await configuracionTelegram(miembro.negocioId);
      if (cfg?.token) {
        const mensaje = estado === "confirmado"
          ? `La tienda confirmó tu pedido #${id.slice(0, 8)}. Gracias por comprar.`
          : estado === "rechazado"
            ? `La tienda no pudo aceptar tu pedido #${id.slice(0, 8)}. Comunícate directamente con el negocio para más información.`
            : `La tienda actualizó tu pedido #${id.slice(0, 8)}.`;
        await enviarTelegram(cfg.token, r.Attributes.chat_id, mensaje).catch((e) => registrar("warn", "telegram_aviso_estado_fallo", { negocio: miembro.negocioId, pedido: id, mensaje: e.message }));
      }
    }
    return json(200, r.Attributes);
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return json(404, { error: "Pedido no encontrado" });
    throw e;
  }
}

async function procesarTelegram(evento) {
  const negocioId = evento.pathParameters?.negocio;
  if (!/^(demo|n-[a-z0-9]{8})$/.test(negocioId ?? "")) return json(404, { error: "Webhook inválido" });
  const cfg = await configuracionTelegram(negocioId);
  const firma = evento.headers?.["x-telegram-bot-api-secret-token"] ?? evento.headers?.["X-Telegram-Bot-Api-Secret-Token"];
  if (!cfg || firma !== cfg.secret) return json(401, { error: "Webhook no autorizado" });
  const update = cuerpoJson(evento);
  if (!update.update_id) return json(200, { ok: true });
  const updateOrden = `update#${update.update_id}`;
  try {
    await dynamo.send(new PutCommand({ TableName: process.env.TABLA_PEDIDOS_TELEGRAM, Item: {
      negocio: negocioId, orden: updateOrden, expira: Math.floor(Date.now() / 1000) + 30 * 86400,
    }, ConditionExpression: "attribute_not_exists(orden)" }));
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return json(200, { ok: true, duplicado: true });
    throw e;
  }
  const m = update.message;
  if (!m?.text || m.chat?.type !== "private") return json(200, { ok: true });
  const texto = m.text.trim();
  // Solo los productos activos: un producto retirado no se ofrece ni se puede pedir
  const productos = (await leerTabla("productos", negocioId)).filter(estaActivo);
  let respuesta;
  if (/^\/(start|ayuda)(@\w+)?\b/i.test(texto)) {
    respuesta = "¡Hola! Consulta inventario escribiendo el nombre del producto. Para pedir: /pedido cantidad nombre exacto, cantidad nombre exacto (ejemplo: /pedido 2 Arroz 1 kg, 1 Leche 1 L). Tu pedido quedará pendiente de confirmación.";
  } else if (/^\/pedido\b/i.test(texto)) {
    const partes = texto.replace(/^\/pedido\b/i, "").trim().split(",").map((x) => x.trim()).filter(Boolean);
    const items = [];
    const errores = [];
    for (const parte of partes) {
      const match = parte.match(/^(\d+)\s+(.+)$/);
      if (!match) { errores.push(`Formato inválido: ${parte}`); continue; }
      const cantidad = Number(match[1]);
      const nombre = sinAcentos(match[2]);
      const candidatos = productos.filter((p) => sinAcentos(p.nombre) === nombre);
      const p = candidatos[0];
      if (!p) errores.push(`No encontré “${match[2]}”. Escribe el nombre tal como aparece en el inventario.`);
      else if (!inventarioDisponible(p)) errores.push(`${p.nombre} está agotado.`);
      else if (cantidad > Number(p.inventario_actual)) errores.push(`Solo quedan ${p.inventario_actual} de ${p.nombre}.`);
      else items.push({ producto_id: p.producto_id, nombre: p.nombre, cantidad, precio_unitario: Number(p.precio), total: cantidad * Number(p.precio) });
    }
    if (!partes.length) errores.push("Indica los productos así: /pedido cantidad nombre exacto, cantidad nombre exacto (ejemplo: /pedido 2 Arroz 1 kg, 1 Leche 1 L)");
    if (errores.length) respuesta = `${errores.join("\n")}\nCorrige el pedido y vuelve a enviarlo.`;
    else {
      const id = randomUUID(); const fecha = new Date().toISOString();
      const total = items.reduce((s, x) => s + x.total, 0);
      await dynamo.send(new PutCommand({ TableName: process.env.TABLA_PEDIDOS_TELEGRAM, Item: {
        negocio: negocioId, orden: `pedido#${id}`, id, fecha, estado: "pendiente", canal: "telegram",
        cliente: m.from?.first_name ?? "Cliente de Telegram", chat_id: String(m.chat.id), items, total,
        expira: Math.floor(Date.now() / 1000) + 30 * 86400,
      }, ConditionExpression: "attribute_not_exists(orden)" }));
      respuesta = `Recibimos tu pedido #${id.slice(0, 8)}. Total estimado: $${total.toLocaleString("es-CO")}. Está pendiente de confirmación de la tienda; te avisaremos cuando lo revisen.`;
      registrar("info", "pedido_telegram_recibido", { negocio: negocioId, pedido: id, unidades: items.length });
    }
  } else {
    const buscar = sinAcentos(texto.replace(/[¿?¡!.,]/g, " "));
    if (buscar.length < 2) {
      await enviarTelegram(cfg.token, m.chat.id, "Escribe el nombre del producto para consultar su disponibilidad, o usa /ayuda.");
      return json(200, { ok: true });
    }
    const coincidencias = productos.filter((p) => sinAcentos(p.nombre).includes(buscar) || buscar.includes(sinAcentos(p.nombre)));
    if (coincidencias.length) {
      respuesta = coincidencias.slice(0, 8)
        .map((p) => `${p.nombre}: ${inventarioDisponible(p) ? `${p.inventario_actual} disponibles · $${Number(p.precio).toLocaleString("es-CO")}` : "agotado"}`)
        .join("\n");
    } else {
      const resultado = await atender(texto, "telegram", negocioId);
      respuesta = resultado.decision === "respondio_solo"
        ? resultado.respuesta
        : "Te comunico con una persona de la tienda.";
    }
  }
  await enviarTelegram(cfg.token, m.chat.id, respuesta);
  return json(200, { ok: true });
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
    if (evento.routeKey === "POST /webhook/telegram/{negocio}") return await procesarTelegram(evento);

    // 2. Las demás: ¿de qué negocio es quien pregunta?
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return json(403, { error: "Tu usuario no pertenece a ningún negocio" });
    switch (evento.routeKey) {
      case "POST /asistente/responder": return await responder(evento, miembro);
      case "GET /asistente/estadisticas": return await estadisticas(miembro);
      case "GET /asistente/telegram":
      case "PUT /asistente/telegram":
      case "DELETE /asistente/telegram": return await gestionarTelegram(evento, miembro);
      case "GET /asistente/pedidos": return await pedidoTelegram(evento, miembro);
      case "POST /asistente/pedidos/{id}/estado": return await cambiarEstadoPedido(evento, miembro);
      case "GET /negocio": return await leerNegocioConTelegram(miembro);
      case "PUT /negocio": return await guardarConfig(evento, miembro);
      default: return json(404, { error: "Ruta no encontrada" });
    }
  } catch (error) {
    registrar("error", "asistente_fallo", { ruta: evento.routeKey, mensaje: error.message });
    return json(502, { error: "El asistente no pudo responder. Intenta de nuevo." });
  }
};
