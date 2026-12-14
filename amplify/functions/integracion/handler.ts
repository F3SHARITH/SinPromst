// =====================================================================
// integracion · Conectar VendeMás con la caja que el negocio YA usa
// ---------------------------------------------------------------------
// Dos caminos (pantalla "Conectar mi caja"):
//   1. Por archivo: exportar las ventas de su caja y subirlas en "Cargar datos".
//   2. Automático: su caja (o un programador) envía cada venta a nuestra API
//      con una LLAVE SECRETA. Esta Lambda maneja ese camino:
//
//   GET    /integracion         (dueño) ¿hay llave? cuándo se creó, ventas recibidas
//   POST   /integracion/llave   (dueño) crea la llave (o la cambia). Se muestra UNA sola vez
//   DELETE /integracion/llave   (dueño) desconecta: la llave deja de servir
//   POST   /integracion/ventas  (la caja externa) encabezado x-api-key + { ventas: [...] }
//
// Seguridad:
//   - En AWS NO se guarda la llave, solo su "huella" SHA-256. Si alguien leyera la
//     tabla, no podría usarla (igual que se guardan las contraseñas).
//   - La llave identifica al negocio: las ventas solo pueden caer en SU carpeta.
//   - Cada venta pasa por las MISMAS reglas de "Cargar datos" (revisarVenta).
//   - API Gateway limita esta ruta a 2 peticiones por segundo.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";
import { Miembro, negocioDelUsuario } from "../compartido/negocio";
import { Fila, agregarVentas, hoyColombia, leerTabla } from "../compartido/archivos-negocio";
import { olvidarCache } from "../compartido/cache";
import { revisarVenta } from "../subir-ventas/handler";
import { exigirTerminos } from "../compartido/terminos";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLA = () => process.env.TABLA_CONFIG;
const MAXIMO_VENTAS = 500; // por petición
const huella = (llave: string) => createHash("sha256").update(llave).digest("hex");
const claveNegocio = (negocioId: string) => `${negocioId}#integracion`;

// ---------- GET /integracion ----------
async function estado(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  const url = `https://${evento.requestContext.domainName}/integracion/ventas`;
  if (miembro.esDemo) return responder(200, { activa: false, url, modo_demo: true });
  const fila = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { clave: claveNegocio(miembro.negocioId) } }))).Item;
  return responder(200, {
    activa: Boolean(fila), url,
    creada: fila?.creada ?? null, termina_en: fila?.termina_en ?? null,
    ventas_recibidas: fila?.ventas_recibidas ?? 0, ultima_recepcion: fila?.ultima_recepcion ?? null,
  });
}

// ---------- POST /integracion/llave ----------
async function crearLlave(miembro: Miembro) {
  if (miembro.esDemo) return responder(200, { modo_demo: true, aviso: "Modo demo: aquí no se crean llaves. En tu negocio real sí." });

  // 1. Si ya había una llave, se borra (la vieja deja de servir de inmediato)
  const anterior = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { clave: claveNegocio(miembro.negocioId) } }))).Item;
  if (anterior?.huella) await dynamo.send(new DeleteCommand({ TableName: TABLA(), Key: { clave: `llave#${anterior.huella}` } }));

  // 2. Llave nueva: "vm_" + 32 bytes al azar (imposible de adivinar)
  const llave = `vm_${randomBytes(32).toString("base64url")}`;
  const creada = new Date().toISOString();
  await dynamo.send(new PutCommand({ TableName: TABLA(), Item: { clave: `llave#${huella(llave)}`, negocio_id: miembro.negocioId, creada } }));
  await dynamo.send(new PutCommand({
    TableName: TABLA(),
    Item: { clave: claveNegocio(miembro.negocioId), huella: huella(llave), termina_en: llave.slice(-4), creada, creada_por: miembro.correo, ventas_recibidas: 0 },
  }));
  registrar("info", "llave_integracion_creada", { negocio: miembro.negocioId });
  // 3. Se devuelve UNA sola vez: después solo se ven los 4 últimos caracteres
  return responder(201, { llave, creada, aviso: "Copia la llave ahora: por seguridad no la volverás a ver." });
}

// ---------- DELETE /integracion/llave ----------
async function borrarLlave(miembro: Miembro) {
  if (miembro.esDemo) return responder(200, { modo_demo: true });
  const fila = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { clave: claveNegocio(miembro.negocioId) } }))).Item;
  if (fila?.huella) await dynamo.send(new DeleteCommand({ TableName: TABLA(), Key: { clave: `llave#${fila.huella}` } }));
  await dynamo.send(new DeleteCommand({ TableName: TABLA(), Key: { clave: claveNegocio(miembro.negocioId) } }));
  registrar("info", "llave_integracion_borrada", { negocio: miembro.negocioId });
  return responder(200, { activa: false });
}

// ---------- POST /integracion/ventas (lo llama la caja externa) ----------
async function recibirVentas(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  // 1. ¿De qué negocio es la llave?
  const llave = String(evento.headers?.["x-api-key"] ?? "").trim();
  if (!/^vm_[A-Za-z0-9_-]{40,50}$/.test(llave)) return responderError(401, "Falta la llave (encabezado x-api-key) o no es válida");
  const registro = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { clave: `llave#${huella(llave)}` } }))).Item;
  if (!registro) return responderError(401, "La llave no es válida o fue desconectada");
  const negocioId = String(registro.negocio_id);

  // 2. Leer y revisar las ventas con las mismas reglas de "Cargar datos"
  let datos: Record<string, unknown>;
  try { datos = leerCuerpoJson(evento); } catch { return responderError(400, "El cuerpo debe ser JSON"); }
  const ventas = Array.isArray(datos.ventas) ? (datos.ventas as Record<string, unknown>[]) : [];
  if (!ventas.length) return responderError(400, 'Envía { "ventas": [ ... ] } con al menos una venta');
  if (ventas.length > MAXIMO_VENTAS) return responderError(400, `Máximo ${MAXIMO_VENTAS} ventas por envío`);

  const [productos, clientes] = await Promise.all([leerTabla("productos", negocioId), leerTabla("clientes", negocioId)]);
  const idsProductos = new Set(productos.map((p) => p.producto_id));
  const idsClientes = new Set(clientes.map((c) => c.cliente_id));
  const validas: Fila[] = [];
  const errores: { fila: number; error: string }[] = [];
  const vistas = new Set<string>();
  ventas.forEach((venta, i) => {
    const revision = revisarVenta(venta ?? {}, idsProductos, idsClientes);
    const clave = `${revision.limpia?.venta_id}|${revision.limpia?.producto_id}`;
    if (revision.error) errores.push({ fila: i + 1, error: revision.error });
    else if (vistas.has(clave)) errores.push({ fila: i + 1, error: "Venta repetida en este envío (mismo venta_id y producto)" });
    else { vistas.add(clave); validas.push(revision.limpia!); }
  });

  // 3. Guardar las buenas en la carpeta del negocio y avisar que los datos cambiaron
  if (validas.length) {
    await agregarVentas(negocioId, `integracion-${hoyColombia()}-${randomUUID().slice(0, 8)}.csv`, validas);
    await olvidarCache(negocioId, true);
    await dynamo.send(new UpdateCommand({
      TableName: TABLA(), Key: { clave: claveNegocio(negocioId) },
      UpdateExpression: "SET ventas_recibidas = if_not_exists(ventas_recibidas, :cero) + :n, ultima_recepcion = :ahora",
      ConditionExpression: "attribute_exists(clave)",
      ExpressionAttributeValues: { ":cero": 0, ":n": validas.length, ":ahora": new Date().toISOString() },
    })).catch(() => {}); // el contador es informativo: si falla, las ventas ya quedaron guardadas
  }
  registrar("info", "ventas_integracion", { negocio: negocioId, guardadas: validas.length, errores: errores.length });
  return responder(validas.length ? 201 : 400, { recibidas: ventas.length, guardadas: validas.length, errores: errores.slice(0, 50) });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    // 1. La ruta de la caja externa no tiene login: la protege la llave
    if (evento.routeKey === "POST /integracion/ventas") return await recibirVentas(evento);

    // 2. Las demás son del dueño del negocio
    if (!esAdministrador(evento)) return responderError(403, "Solo el dueño conecta la caja");
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");
    if (evento.routeKey !== "GET /integracion") {
      const bloqueo = await exigirTerminos(evento, miembro); // crear o borrar la llave
      if (bloqueo) return bloqueo;
    }
    switch (evento.routeKey) {
      case "GET /integracion": return await estado(evento, miembro);
      case "POST /integracion/llave": return await crearLlave(miembro);
      case "DELETE /integracion/llave": return await borrarLlave(miembro);
      default: return responderError(404, "Ruta no encontrada");
    }
  } catch (error) {
    registrar("error", "integracion_fallo", { ruta: evento.routeKey, mensaje: (error as Error).message });
    return responderError(502, "No pudimos completar la operación. Intenta de nuevo.");
  }
};
