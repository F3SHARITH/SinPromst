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
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SSMClient, GetParameterCommand, PutParameterCommand, DeleteParameterCommand } from "@aws-sdk/client-ssm";
import { esAdministrador, gruposDelUsuario, GRUPO_COLABORADOR } from "../compartido/roles";
import { negocioDelUsuario, nombreDelNegocio } from "../compartido/negocio";
import { responderMensaje } from "./agente.mjs";
import { guardarNegocio, leerNegocio, validarNegocio } from "./negocio.mjs";
import { agregarAlCarrito, inventarioDisponible, opcionesDeProducto, productosParecidos, promptSugerencias, resumenCarrito, sinAcentos } from "./telegram.mjs";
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
    if (r.Attributes?.canal === "telegram" && r.Attributes?.chat_id) {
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

const claveSesionTelegram = (chatId) => `chat#${chatId}`;
const expiraEnTreintaDias = () => Math.floor(Date.now() / 1000) + 30 * 86400;

async function leerSesionTelegram(negocioId, chatId) {
  const r = await dynamo.send(new GetCommand({
    TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
    Key: { negocio: negocioId, orden: claveSesionTelegram(chatId) },
  }));
  return r.Item ?? null;
}

async function guardarSesionTelegram(sesion) {
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
    Item: { ...sesion, expira: expiraEnTreintaDias(), actualizado: new Date().toISOString() },
  }));
}

async function crearPedidoTelegram(negocioId, sesion, mensaje) {
  const id = randomUUID(); const fecha = new Date().toISOString();
  const items = sesion.carrito.map((x) => ({ ...x }));
  const total = items.reduce((suma, x) => suma + x.total, 0);
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
    Item: {
      negocio: negocioId, orden: `pedido#${id}`, id, fecha, estado: "pendiente", canal: "telegram",
      cliente: mensaje.from?.first_name ?? "Cliente de Telegram", chat_id: String(mensaje.chat.id), items, total,
      metodo_pago: sesion.metodo_pago, metodo_entrega: sesion.metodo_entrega,
      direccion_entrega: sesion.direccion_entrega ?? "", direccion_tienda: sesion.direccion_tienda ?? "",
      contacto_tienda: sesion.contacto_tienda ?? "", tiempo_estimado_minutos: sesion.tiempo_estimado_minutos ?? null,
      expira: expiraEnTreintaDias(),
    },
    ConditionExpression: "attribute_not_exists(orden)",
  }));
  sesion.estado = "libre"; sesion.carrito = []; sesion.pendiente = null; sesion.sugerencias = [];
  delete sesion.metodo_pago; delete sesion.metodo_entrega; delete sesion.direccion_entrega;
  delete sesion.direccion_tienda; delete sesion.contacto_tienda; delete sesion.tiempo_estimado_minutos;
  registrar("info", "pedido_telegram_recibido", { negocio: negocioId, pedido: id, unidades: items.length });
  return `¡Listo! Recibimos tu pedido #${id.slice(0, 8)} por ${items.length} producto(s), con un total estimado de $${total.toLocaleString("es-CO")}. La tienda debe confirmarlo; te avisaremos por aquí.`;
}

async function datosTiendaParaEntrega(negocioId) {
  const [config, fila] = await Promise.all([
    leerNegocio(negocioId),
    dynamo.send(new GetCommand({ TableName: process.env.TABLA_NEGOCIOS, Key: { negocio_id: negocioId } })),
  ]);
  const tienda = fila.Item ?? {};
  return {
    direccion: String(config.direccion || tienda.direccion || "").trim(),
    ciudad: String(tienda.ciudad || "").trim(),
    telefono: String(tienda.celular || tienda.telefono || "").trim(),
    pagos: String(config.pagos || "").trim(),
  };
}

async function estimarEsperaDomicilio(negocioId) {
  let pendientes = 0;
  let ExclusiveStartKey;
  do {
    const resultado = await dynamo.send(new QueryCommand({
      TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
      KeyConditionExpression: "negocio = :n AND begins_with(orden, :p)",
      ExpressionAttributeValues: { ":n": negocioId, ":p": "pedido#" },
      ProjectionExpression: "#estado",
      ExpressionAttributeNames: { "#estado": "estado" },
      ExclusiveStartKey,
    }));
    pendientes += (resultado.Items ?? []).filter((pedido) => ["pendiente", "confirmado"].includes(pedido.estado)).length;
    ExclusiveStartKey = resultado.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return Math.min(180, 20 + pendientes * 10);
}

async function completarPedidoEnTelegram(negocioId, sesion, mensaje, datos = {}) {
  Object.assign(sesion, datos);
  return crearPedidoTelegram(negocioId, sesion, mensaje);
}

async function procesarTelegram(evento) {
  const negocioId = evento.pathParameters?.negocio;
  if (!/^(demo|n-[a-z0-9]{8})$/.test(negocioId ?? "")) return json(404, { error: "Webhook inválido" });
  const cfg = await configuracionTelegram(negocioId);
  const firma = evento.headers?.["x-telegram-bot-api-secret-token"] ?? evento.headers?.["X-Telegram-Bot-Api-Secret-Token"];
  if (!cfg || firma !== cfg.secret) return json(401, { error: "Webhook no autorizado" });
  const update = cuerpoJson(evento);
  if (!update.update_id) return json(200, { ok: true });
  try {
    await dynamo.send(new PutCommand({ TableName: process.env.TABLA_PEDIDOS_TELEGRAM, Item: {
      negocio: negocioId, orden: `update#${update.update_id}`, expira: expiraEnTreintaDias(),
    }, ConditionExpression: "attribute_not_exists(orden)" }));
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return json(200, { ok: true, duplicado: true });
    throw e;
  }
  const m = update.message;
  if (!m?.text || m.chat?.type !== "private") return json(200, { ok: true });

  const chatId = String(m.chat.id);
  const texto = m.text.trim();
  const esInicio = /^\/start(@\w+)?\b/i.test(texto);
  const existente = await leerSesionTelegram(negocioId, chatId);
  const primeraVez = !existente;
  const sesion = existente ?? {
    negocio: negocioId, orden: claveSesionTelegram(chatId), tipo: "sesion_telegram",
    chat_id: chatId, cliente: m.from?.first_name ?? "Cliente de Telegram", estado: "libre", carrito: [],
    tienda: await nombreDelNegocio(negocioId),
  };
  sesion.carrito ??= [];
  const productos = (await leerTabla("productos", negocioId)).filter(estaActivo);
  const ayuda = `Hola, ${sesion.cliente}. Para consultar existencias, escribe el nombre de un producto. Para armar un pedido, escribe /pedido y te guío paso a paso. Puedes añadir varios productos, revisar el total y escribir “finalizar” cuando termines. La tienda confirmará la compra. Escribe /cancelar para detener el pedido.`;
  const bienvenida = `¡Hola! 👋 Te damos la bienvenida a ${sesion.tienda}. Estoy aquí para ayudarte con los productos y tus pedidos.`;
  let respuesta = "";

  if (/^\/(start|ayuda)(@\w+)?\b/i.test(texto)) {
    respuesta = ayuda;
  } else if (/^\/cancelar(@\w+)?\b/i.test(texto)) {
    sesion.estado = "libre"; sesion.carrito = []; sesion.pendiente = null; sesion.sugerencias = [];
    delete sesion.metodo_pago; delete sesion.metodo_entrega; delete sesion.direccion_entrega;
    delete sesion.direccion_tienda; delete sesion.contacto_tienda; delete sesion.tiempo_estimado_minutos;
    respuesta = "Listo, cancelé el pedido en preparación. No se registró ninguna compra. Cuando quieras, puedes empezar de nuevo con /pedido.";
  } else if (sesion.estado === "pago") {
    sesion.metodo_pago = texto.slice(0, 80);
    sesion.estado = "entrega";
    respuesta = "¿Cómo quieres recibirlo? Responde “domicilio” o “local” para recogerlo en la tienda.";
  } else if (sesion.estado === "entrega") {
    const opcionEntrega = sinAcentos(texto);
    const tienda = await datosTiendaParaEntrega(negocioId);
    if (/^(local|recoger|recogida|tienda|paso por el|voy por el)$/.test(opcionEntrega)) {
      sesion.metodo_entrega = "local";
      sesion.direccion_tienda = [tienda.direccion, tienda.ciudad].filter(Boolean).join(", ");
      sesion.contacto_tienda = tienda.telefono;
      const direccionTienda = sesion.direccion_tienda || "Dirección pendiente de configurar";
      const contactoTienda = sesion.contacto_tienda || "Número pendiente de configurar";
      respuesta = await completarPedidoEnTelegram(negocioId, sesion, m);
      respuesta += `\n\nRecogida en tienda: ${direccionTienda}.\nContacto: ${contactoTienda}.`;
    } else if (/^(domicilio|a domicilio|envio|envío|entrega)$/.test(opcionEntrega)) {
      sesion.metodo_entrega = "domicilio"; sesion.estado = "direccion";
      respuesta = "Compárteme la dirección completa para la entrega a domicilio, incluyendo barrio y municipio.";
    } else {
      respuesta = "No reconocí esa opción. Responde “domicilio” para recibirlo en casa o “local” para recogerlo en la tienda.";
    }
  } else if (sesion.estado === "direccion") {
    if (texto.length < 8) respuesta = "Escribe una dirección más completa, con barrio y municipio, para coordinar la entrega.";
    else {
      const minutos = await estimarEsperaDomicilio(negocioId);
      sesion.direccion_entrega = texto.slice(0, 300);
      sesion.tiempo_estimado_minutos = minutos;
      respuesta = await completarPedidoEnTelegram(negocioId, sesion, m);
      respuesta += `\n\nDirección de entrega: ${texto.slice(0, 300)}. Tiempo estimado: ${minutos} minutos, según los pedidos que la tienda tiene pendientes. La tienda confirmará el horario final.`;
    }
  } else if (sesion.estado === "sugerencia") {
    const sinEleccion = /^(0|no|ninguna|ninguno|omitir|paso)$/i.test(texto);
    const indice = Number(texto);
    const producto = Number.isInteger(indice) && indice > 0 ? sesion.sugerencias?.[indice - 1] : null;
    if (sinEleccion) {
      sesion.estado = sesion.modo_pedido ? "producto" : "libre";
      sesion.pendiente = null; sesion.sugerencias = [];
      respuesta = sesion.modo_pedido ? "De acuerdo, no agregué esa opción. ¿Qué otro producto te gustaría pedir?" : "Entendido. No agregué ningún producto. Puedes consultar otro producto cuando quieras.";
    } else if (!producto) {
      sesion.estado = "producto"; sesion.pendiente = null; sesion.sugerencias = [];
      sesion.modo_pedido = true;
      respuesta = "No reconocí esa opción. Puedes escribir el nombre de otro producto o enviar 0 para no elegir ninguno.";
    } else {
      sesion.pendiente = { producto_id: producto.producto_id, nombre: producto.nombre, cantidad: sesion.pendiente?.cantidad ?? null };
      sesion.sugerencias = []; sesion.estado = "cantidad"; sesion.modo_pedido = true;
      respuesta = `Elegiste ${producto.nombre}, con ${producto.inventario_actual} disponibles a $${Number(producto.precio).toLocaleString("es-CO")}. ¿Cuántas unidades deseas agregar?`;
      if (sesion.pendiente.cantidad) {
        const cantidad = Number(sesion.pendiente.cantidad);
        if (cantidad <= Number(producto.inventario_actual)) {
          agregarAlCarrito(sesion, producto, cantidad); sesion.pendiente = null; sesion.estado = "mas";
          respuesta = `Agregué ${cantidad} × ${producto.nombre}.\n\n${resumenCarrito(sesion)}\n\n¿Quieres añadir otro producto? Escribe su nombre o “finalizar”.`;
        } else respuesta += ` Solo hay ${producto.inventario_actual}; indica una cantidad menor o igual.`;
      }
    }
  } else if (sesion.estado === "cantidad") {
    const cantidad = Number(texto.match(/^\s*(\d+)\b/)?.[1]);
    const producto = productos.find((p) => p.producto_id === sesion.pendiente?.producto_id);
    if (!Number.isInteger(cantidad) || cantidad < 1) respuesta = `Escribe cuántas unidades deseas de ${sesion.pendiente?.nombre ?? "este producto"}, usando un número entero.`;
    else if (!producto || !inventarioDisponible(producto)) {
      sesion.estado = "producto"; sesion.pendiente = null;
      respuesta = "Ese producto se agotó mientras preparábamos tu pedido. Dime qué otro producto te interesa.";
    } else if (cantidad > Number(producto.inventario_actual)) {
      respuesta = `Por ahora solo hay ${producto.inventario_actual} de ${producto.nombre}. ¿Qué cantidad deseas pedir?`;
    } else {
      agregarAlCarrito(sesion, producto, cantidad); sesion.pendiente = null; sesion.estado = "mas";
      respuesta = `Agregué ${cantidad} × ${producto.nombre}.\n\n${resumenCarrito(sesion)}\n\n¿Quieres añadir otro producto? Escribe su nombre o “finalizar”.`;
    }
  } else if (sesion.estado === "mas" && /^(finalizar|terminar|listo|confirmar pedido|no|no gracias)$/i.test(texto)) {
    if (sesion.carrito.length) {
      sesion.estado = "pago";
      const tienda = await datosTiendaParaEntrega(negocioId);
      respuesta = `${resumenCarrito(sesion)}\n\n¿Qué método de pago prefieres?${tienda.pagos ? ` Opciones del negocio: ${tienda.pagos}.` : " Escribe el método que usarás."}`;
    } else respuesta = "Tu lista está vacía. Escribe el nombre de un producto para empezar o /cancelar para salir.";
  } else {
    const comandoPedido = texto.match(/^\/pedido(?:@\w+)?\s*(.*)$/i);
    const intencionPedido = /\b(quiero|quisiera|deseo|me gustaria|me gustaría)\b.*\b(pedir|pedido|comprar)\b/i.test(texto);
    const inicioPedido = Boolean(comandoPedido) || intencionPedido;
    if (inicioPedido && sesion.estado !== "producto" && sesion.estado !== "mas") {
      sesion.estado = "producto"; sesion.modo_pedido = true; sesion.pendiente = null; sesion.sugerencias = [];
      sesion.carrito = [];
      const despuesDeVerbo = texto.match(/\b(?:pedir|comprar)\s+(.+)$/i)?.[1]
        ?? texto.match(/\bpedido\s+(?:de\s+)?(.+)$/i)?.[1] ?? "";
      const entrada = (comandoPedido?.[1] || despuesDeVerbo).trim();
      if (!entrada) respuesta = "¡Claro! ¿Qué producto te gustaría pedir? Puedes enviarme el nombre tal como lo conoces.";
      else {
        const conCantidad = entrada.match(/^(\d+)\s+(.+)$/);
        const consulta = conCantidad ? conCantidad[2] : entrada;
        const cantidad = conCantidad ? Number(conCantidad[1]) : null;
        const opciones = opcionesDeProducto(consulta, productos);
        if (opciones.producto) {
          const p = opciones.producto;
          if (cantidad && cantidad <= Number(p.inventario_actual)) {
            agregarAlCarrito(sesion, p, cantidad); sesion.estado = "mas";
            respuesta = `Agregué ${cantidad} × ${p.nombre}.\n\n${resumenCarrito(sesion)}\n\n¿Quieres añadir otro producto? Escribe su nombre o “finalizar”.`;
          } else {
            sesion.estado = "cantidad"; sesion.pendiente = { producto_id: p.producto_id, nombre: p.nombre, cantidad };
            respuesta = cantidad
              ? `Solo hay ${p.inventario_actual} de ${p.nombre}. ¿Qué cantidad deseas pedir?`
              : `${p.nombre} sí está disponible: ${p.inventario_actual} unidades a $${Number(p.precio).toLocaleString("es-CO")}. ¿Cuántas deseas?`;
          }
        } else {
          sesion.sugerencias = opciones.sugerencias ?? [];
          sesion.estado = sesion.sugerencias.length ? "sugerencia" : "producto";
          sesion.modo_pedido = true;
          sesion.pendiente = sesion.sugerencias.length ? { consulta, cantidad } : null;
          respuesta = opciones.agotado
            ? `${opciones.agotado.nombre} está agotado por ahora.\n\n${promptSugerencias(consulta, sesion.sugerencias)}`
            : promptSugerencias(consulta, sesion.sugerencias);
        }
      }
    } else if (sesion.estado === "mas" && inicioPedido && !comandoPedido?.[1] && !/\b(?:pedir|comprar)\s+\S+/i.test(texto)) {
      sesion.estado = "producto"; sesion.modo_pedido = true;
      respuesta = "Perfecto, ¿qué otro producto te gustaría agregar?";
    } else if (sesion.estado === "mas" && comandoPedido && !comandoPedido[1].trim()) {
      sesion.estado = "producto"; sesion.modo_pedido = true;
      respuesta = "Perfecto, ¿qué otro producto te gustaría agregar?";
    } else if (sesion.estado === "mas" && /^(si|sí|otro|otra|agregar|añadir|añadir otro)$/i.test(texto)) {
      sesion.estado = "producto"; sesion.modo_pedido = true;
      respuesta = "¿Qué otro producto te gustaría agregar?";
    } else if (sesion.estado === "producto" || sesion.estado === "mas") {
      const textoProducto = comandoPedido ? comandoPedido[1].trim()
        : intencionPedido ? texto.match(/\b(?:pedir|comprar)\s+(.+)$/i)?.[1] ?? texto : texto;
      if (!textoProducto) respuesta = "¿Qué producto te gustaría agregar?";
      else {
        const entrada = textoProducto.match(/^(\d+)\s+(.+)$/);
        const consulta = entrada ? entrada[2] : textoProducto;
        const cantidad = entrada ? Number(entrada[1]) : null;
        const opciones = opcionesDeProducto(consulta, productos);
        if (opciones.producto) {
          const p = opciones.producto;
          if (cantidad && cantidad <= Number(p.inventario_actual)) {
            agregarAlCarrito(sesion, p, cantidad); sesion.estado = "mas";
            respuesta = `Agregué ${cantidad} × ${p.nombre}.\n\n${resumenCarrito(sesion)}\n\n¿Quieres añadir otro producto? Escribe su nombre o “finalizar”.`;
          } else {
            sesion.estado = "cantidad"; sesion.pendiente = { producto_id: p.producto_id, nombre: p.nombre, cantidad };
            respuesta = cantidad
              ? `Solo hay ${p.inventario_actual} de ${p.nombre}. ¿Qué cantidad deseas pedir?`
              : `${p.nombre} sí está disponible: ${p.inventario_actual} unidades a $${Number(p.precio).toLocaleString("es-CO")}. ¿Cuántas deseas?`;
          }
        } else {
        sesion.sugerencias = opciones.sugerencias ?? [];
        sesion.estado = sesion.sugerencias.length ? "sugerencia" : "producto";
        sesion.modo_pedido = true;
        sesion.pendiente = sesion.sugerencias.length ? { consulta, cantidad } : null;
          respuesta = opciones.agotado
            ? `${opciones.agotado.nombre} está agotado por ahora.\n\n${promptSugerencias(consulta, sesion.sugerencias)}`
            : promptSugerencias(consulta, sesion.sugerencias);
        }
      }
    } else {
      const buscar = sinAcentos(texto.replace(/[¿?¡!.,]/g, " ")).trim();
      const saludo = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal)$/i.test(buscar);
      const coincidencias = productos.filter((p) => sinAcentos(p.nombre).includes(buscar) || buscar.includes(sinAcentos(p.nombre)));
      if (saludo) respuesta = ayuda;
      else if (buscar.length >= 2 && coincidencias.some(inventarioDisponible)) {
        respuesta = `${coincidencias.filter(inventarioDisponible).slice(0, 8).map((p) => `${p.nombre}: ${p.inventario_actual} disponibles · $${Number(p.precio).toLocaleString("es-CO")}`).join("\n")}\n\nPara pedir, escribe /pedido y te acompaño paso a paso.`;
      } else if (buscar.length >= 2 && coincidencias.length) {
        const sugerencias = productosParecidos(texto, productos);
        sesion.estado = sugerencias.length ? "sugerencia" : "libre"; sesion.modo_pedido = false;
        sesion.pendiente = sugerencias.length ? { consulta: texto, cantidad: null } : null; sesion.sugerencias = sugerencias;
        respuesta = `${coincidencias[0].nombre} está agotado por ahora.\n\n${promptSugerencias(texto, sugerencias)}`;
      } else if (buscar.length >= 2) {
        const sugerencias = productosParecidos(texto, productos);
        if (sugerencias.length) {
          sesion.estado = "sugerencia"; sesion.modo_pedido = false; sesion.pendiente = { consulta: texto, cantidad: null }; sesion.sugerencias = sugerencias;
          respuesta = promptSugerencias(texto, sugerencias);
        } else {
          const resultado = await atender(texto, "telegram", negocioId);
          respuesta = resultado.decision === "respondio_solo" ? resultado.respuesta : "Puedo ayudarte a consultar productos y preparar un pedido. Escribe /pedido para empezar.";
        }
      } else respuesta = ayuda;
    }
  }

  const mensajeFinal = `${primeraVez || esInicio ? `${bienvenida}\n\n` : ""}${respuesta}`;
  await guardarSesionTelegram(sesion);
  await enviarTelegram(cfg.token, m.chat.id, mensajeFinal);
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
  const contactos = datos.entry?.[0]?.changes?.[0]?.value?.contacts ?? [];
  for (const m of mensajes.filter((x) => x.type === "text").slice(0, 5)) {
    const resultado = await atender(m.text.body, "whatsapp", process.env.WHATSAPP_NEGOCIO || "demo");
    if (resultado.intencion === "pedido") {
      const id = randomUUID();
      const contacto = contactos.find((c) => c.wa_id === m.from);
      await dynamo.send(new PutCommand({
        TableName: process.env.TABLA_PEDIDOS_TELEGRAM,
        Item: {
          negocio: process.env.WHATSAPP_NEGOCIO || "demo", orden: `pedido#${id}`, id,
          fecha: new Date().toISOString(), estado: "pendiente", canal: "whatsapp",
          cliente: contacto?.profile?.name || "Cliente de WhatsApp", telefono: String(m.from ?? ""),
          detalle: String(m.text.body).slice(0, 2000), expira: Math.floor(Date.now() / 1000) + 30 * 86400,
        },
        ConditionExpression: "attribute_not_exists(orden)",
      }));
      registrar("info", "solicitud_pedido_whatsapp_guardada", { negocio: process.env.WHATSAPP_NEGOCIO || "demo", pedido: id });
    }
    if (resultado.decision === "respondio_solo" || resultado.intencion === "pedido") {
      // Responder por la API de WhatsApp (Graph API de Meta)
      const texto = resultado.decision === "respondio_solo"
        ? resultado.respuesta
        : "Recibimos tu solicitud de pedido. El equipo de la tienda revisará los productos y te contactará para confirmar disponibilidad y total.";
      await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: m.from, type: "text", text: { body: texto } }),
      });
    }
    // Los pedidos que requieren revisión quedan disponibles en el menú Pedidos.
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
