// =====================================================================
// negocio.mjs · Los datos del negocio que usa el asistente
// ---------------------------------------------------------------------
//   - leerNegocio():   horario, domicilio, pagos, tono y preguntas frecuentes
//                      (de DynamoDB; si nunca se guardaron, unos de ejemplo)
//   - guardarNegocio(): valida y guarda (solo administrador)
//   - leerProductos(): nombre, precio y si hay, desde Athena (tabla productos).
//                      Se guardan 5 minutos en memoria para no consultar Athena
//                      en cada mensaje (más rápido y más barato).
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ejecutarConsulta } from "../../../backend/funciones/acciones-de-hoy/athena.mjs";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const CLAVE = "negocio";

// Configuración de ejemplo: se muestra marcada como "de ejemplo" hasta que el administrador la guarde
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

export async function leerNegocio() {
  const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: CLAVE } }));
  if (!guardado.Item) return { ...NEGOCIO_EJEMPLO, es_ejemplo: true };
  const { clave, ...datos } = guardado.Item;
  return { ...NEGOCIO_EJEMPLO, ...datos, es_ejemplo: false };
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

export async function guardarNegocio(negocio) {
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_CONFIG,
    Item: { clave: CLAVE, ...negocio, actualizadoEn: new Date().toISOString() },
  }));
}

// ---------- Productos (Athena) con memoria de 5 minutos ----------
let productosEnMemoria = null;
let leidosEn = 0;
const CINCO_MINUTOS = 5 * 60 * 1000;

export async function leerProductos() {
  if (productosEnMemoria && Date.now() - leidosEn < CINCO_MINUTOS) return productosEnMemoria;
  // Solo nombre, precio y si hay: el costo y las cantidades exactas no se le dan a la IA
  const filas = await ejecutarConsulta(
    "SELECT nombre, CAST(precio AS BIGINT) AS precio, CAST(inventario_actual AS INTEGER) > 0 AS disponible FROM productos ORDER BY nombre",
  );
  productosEnMemoria = filas.map((fila) => ({
    nombre: fila.nombre,
    precio: Number(fila.precio),
    disponible: fila.disponible === "true",
  }));
  leidosEn = Date.now();
  return productosEnMemoria;
}
