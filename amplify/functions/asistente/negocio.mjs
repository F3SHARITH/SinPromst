// =====================================================================
// negocio.mjs · Los datos del negocio que usa el asistente
// ---------------------------------------------------------------------
// Cada negocio tiene los suyos (clave "<negocio>#negocio" en TablaConfig).
//   - leerNegocio(id):     horario, domicilio, pagos, tono y preguntas frecuentes.
//                          La DEMO usa unos de ejemplo; un negocio real que aún no
//                          los guarda recibe campos vacíos y "configurado": false
//                          (el asistente no inventa: pasa a una persona).
//   - guardarNegocio(id):  valida y guarda (solo administrador)
//   - leerProductos(id):   nombre, precio y si hay, desde Athena (solo ese negocio).
//                          Se guardan 5 minutos en memoria (más rápido y más barato).
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ejecutarDelNegocio } from "../compartido/athena-negocio.mjs";
import { nombreDelNegocio } from "../compartido/negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const clave = (negocioId) => `${negocioId}#negocio`;

// Configuración de ejemplo: SOLO para el negocio de demo
export const NEGOCIO_EJEMPLO = {
  nombre: "Tienda Doña Carmen",
  tipo: "tienda",
  sedes: 1,
  horario: "Todos los días de 7:00 a. m. a 9:00 p. m.",
  domicilio: "Domicilio gratis en compras desde $30.000. Si la compra es menor, cuesta $3.000.",
  pagos: "Efectivo, Nequi y Daviplata",
  tono: "cercano",
  bienvenida: "¡Hola! Gracias por escribir a Tienda Doña Carmen.",
  preguntas_frecuentes: [
    { pregunta: "¿Fían?", respuesta: "Por ahora solo vendemos de contado. ¡Gracias por entender!" },
  ],
};

// Un negocio real recién creado: todo vacío (nada inventado)
const NEGOCIO_VACIO = {
  tipo: "tienda", sedes: 1, horario: "", domicilio: "", pagos: "", tono: "cercano", bienvenida: "", preguntas_frecuentes: [],
};

export async function leerNegocio(negocioId) {
  const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: clave(negocioId) } }));
  if (guardado.Item) {
    const { clave: _clave, ...datos } = guardado.Item;
    return { ...NEGOCIO_VACIO, ...datos, es_ejemplo: false, configurado: true };
  }
  if (negocioId === "demo") return { ...NEGOCIO_EJEMPLO, es_ejemplo: true, configurado: true };
  return { ...NEGOCIO_VACIO, nombre: await nombreDelNegocio(negocioId), es_ejemplo: false, configurado: false };
}

// Valida lo que manda el formulario. Devuelve { negocio, errores }.
export function validarNegocio(datos) {
  const texto = (valor, maximo) => String(valor ?? "").trim().slice(0, maximo);
  const negocio = {
    nombre: texto(datos.nombre, 80),
    tipo: texto(datos.tipo, 20),
    sedes: Number(datos.sedes ?? 1),
    horario: texto(datos.horario, 200),
    domicilio: texto(datos.domicilio, 300),
    pagos: texto(datos.pagos, 200),
    tono: datos.tono === "formal" ? "formal" : "cercano",
    bienvenida: texto(datos.bienvenida, 200),
    preguntas_frecuentes: (Array.isArray(datos.preguntas_frecuentes) ? datos.preguntas_frecuentes : [])
      .slice(0, 10)
      .map((p) => ({ pregunta: texto(p?.pregunta, 150), respuesta: texto(p?.respuesta, 300) }))
      .filter((p) => p.pregunta && p.respuesta),
  };
  const errores = {};
  if (negocio.nombre.length < 2) errores.nombre = "Escribe el nombre del negocio";
  if (!["tienda", "minimercado", "cadena", "otro"].includes(negocio.tipo)) errores.tipo = "Elige el tipo de negocio";
  if (!Number.isInteger(negocio.sedes) || negocio.sedes < 1 || negocio.sedes > 500) errores.sedes = "Las sedes van de 1 a 500";
  if (negocio.horario.length < 3) errores.horario = "Escribe el horario";
  if (negocio.domicilio.length < 3) errores.domicilio = "Explica cómo funciona el domicilio";
  if (negocio.pagos.length < 3) errores.pagos = "Escribe las formas de pago";
  return { negocio, errores };
}

export async function guardarNegocio(negocioId, negocio) {
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_CONFIG,
    Item: { clave: clave(negocioId), ...negocio, actualizadoEn: new Date().toISOString() },
  }));
  // El nombre también se guarda en TablaNegocios (lo usan las acciones, el menú y el equipo VendeMás)
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_NEGOCIOS,
    Key: { negocio_id: negocioId },
    UpdateExpression: "SET nombre = :nombre",
    ConditionExpression: "attribute_exists(negocio_id)",
    ExpressionAttributeValues: { ":nombre": negocio.nombre },
  })).catch(() => {}); // si no existe la fila (no debería pasar), no es grave
}

// ---------- Productos (Athena) con memoria de 5 minutos, por negocio ----------
const memoria = new Map(); // negocioId -> { productos, leidosEn }
const CINCO_MINUTOS = 5 * 60 * 1000;

export async function leerProductos(negocioId) {
  const guardado = memoria.get(negocioId);
  if (guardado && Date.now() - guardado.leidosEn < CINCO_MINUTOS) return guardado.productos;
  // Solo nombre, precio y si hay: el costo y las cantidades exactas no se le dan a la IA
  const filas = await ejecutarDelNegocio(negocioId)(
    // Los productos retirados (activo = 'no') no se ofrecen por WhatsApp
    "SELECT nombre, CAST(precio AS BIGINT) AS precio, CAST(inventario_actual AS INTEGER) > 0 AS disponible FROM productos WHERE coalesce(activo, '') <> 'no' ORDER BY nombre",
  );
  const productos = filas.map((fila) => ({
    nombre: fila.nombre,
    precio: Number(fila.precio),
    disponible: fila.disponible === "true",
  }));
  memoria.set(negocioId, { productos, leidosEn: Date.now() });
  return productos;
}
