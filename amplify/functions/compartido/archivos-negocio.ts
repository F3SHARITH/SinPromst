// =====================================================================
// archivos-negocio.ts · Los archivos CSV de cada negocio en S3
// ---------------------------------------------------------------------
// Cada negocio tiene su carpeta en cada tabla (así lo lee Athena):
//   vendemas-n/productos/negocio=<id>/productos.csv   (1 archivo: se REEMPLAZA)
//   vendemas-n/clientes/negocio=<id>/clientes.csv     (1 archivo: se REEMPLAZA)
//   vendemas-n/ventas/negocio=<id>/<varios>.csv       (muchos: las ventas se SUMAN)
//   vendemas-n/chats/negocio=<id>/<varios>.jsonl
// Las columnas van en el MISMO orden que las tablas de Glue (Athena lee por posición).
// =====================================================================

import { S3Client, GetObjectCommand, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3";
// La misma regla de compartido/negocio.ts ("demo" o "n-" + 8 letras/números): nunca se escribe fuera de su carpeta
const ID_NEGOCIO_VALIDO = /^(demo|n-[a-z0-9]{8})$/;

const s3 = new S3Client({});

export const COLUMNAS = {
  // "medio_pago" va al final: los archivos viejos no lo traen (cuenta como vacío)
  ventas: ["venta_id", "fecha", "dia_semana", "cliente_id", "producto_id", "cantidad", "precio_unitario", "total", "canal", "medio_pago"],
  // "activo": "no" = producto retirado (no se vende, pero sus ventas viejas conservan el nombre).
  // Vacío o "si" = activo. Los archivos viejos no traen esta columna: cuentan como activos.
  // Desde la plantilla avanzada (v2) van más columnas AL FINAL (los archivos viejos siguen sirviendo).
  // Un SERVICIO (tipo = "servicio") no maneja existencias: inventario_actual queda vacío.
  productos: [
    "producto_id", "nombre", "categoria", "costo", "precio", "inventario_actual", "activo",
    "tipo", "codigo_barras", "subcategoria", "marca", "presentacion", "unidad_medida", "iva_porcentaje",
    "stock_minimo", "proveedor", "fecha_vencimiento", "ubicacion", "duracion_minutos", "descripcion",
  ],
  clientes: ["cliente_id", "nombre", "barrio", "fecha_registro", "telefono"],
} as const;

export type Tabla = keyof typeof COLUMNAS | "chats";
export type Fila = Record<string, string>;

// ¿El producto se puede vender? (solo "no" lo retira)
export const estaActivo = (producto: Fila) => producto.activo !== "no";

// ¿Es un servicio? (no tiene existencias que contar ni descontar)
export const esServicio = (producto: Fila) => producto.tipo === "servicio";

// Carpeta de una tabla para un negocio (valida el id: nunca se escribe fuera de su carpeta)
export function carpeta(tabla: Tabla, negocioId: string): string {
  if (!ID_NEGOCIO_VALIDO.test(negocioId)) throw new Error("Negocio inválido");
  return `vendemas-n/${tabla}/negocio=${negocioId}/`;
}

// ---------- CSV ----------

// Un valor con comas, comillas o saltos de línea va entre comillas ("dobles" adentro)
function celda(valor: unknown): string {
  const texto = String(valor ?? "").replace(/[\r\n]+/g, " ");
  return /[",]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function aCsv(columnas: readonly string[], filas: Fila[]): string {
  const lineas = [columnas.join(","), ...filas.map((fila) => columnas.map((c) => celda(fila[c])).join(","))];
  return `${lineas.join("\n")}\n`;
}

// Lee un CSV sencillo (con comillas) a una lista de objetos usando la primera línea como títulos
export function desdeCsv(texto: string): Fila[] {
  const filas: string[][] = [];
  let actual: string[] = [];
  let valor = "";
  let enComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enComillas) {
      if (c === '"' && texto[i + 1] === '"') { valor += '"'; i++; }
      else if (c === '"') enComillas = false;
      else valor += c;
    } else if (c === '"') enComillas = true;
    else if (c === ",") { actual.push(valor); valor = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      actual.push(valor); valor = "";
      if (actual.some((v) => v !== "")) filas.push(actual);
      actual = [];
    } else valor += c;
  }
  if (valor !== "" || actual.length) { actual.push(valor); if (actual.some((v) => v !== "")) filas.push(actual); }
  const [titulos, ...resto] = filas;
  if (!titulos) return [];
  return resto.map((f) => Object.fromEntries(titulos.map((t, i) => [t.trim(), (f[i] ?? "").trim()])));
}

// ---------- S3 ----------

// Lee el archivo único de productos o clientes del negocio ([] si todavía no existe)
export async function leerTabla(tabla: "productos" | "clientes", negocioId: string): Promise<Fila[]> {
  try {
    const respuesta = await s3.send(new GetObjectCommand({ Bucket: process.env.BUCKET_DATOS, Key: `${carpeta(tabla, negocioId)}${tabla}.csv` }));
    return desdeCsv(await respuesta.Body!.transformToString("utf-8"));
  } catch (error) {
    if ((error as Error).name === "NoSuchKey") return [];
    throw error;
  }
}

// Reemplaza el archivo único de productos o clientes del negocio
export async function escribirTabla(tabla: "productos" | "clientes", negocioId: string, filas: Fila[]) {
  await s3.send(new PutObjectCommand({
    Bucket: process.env.BUCKET_DATOS,
    Key: `${carpeta(tabla, negocioId)}${tabla}.csv`,
    Body: aCsv(COLUMNAS[tabla], filas),
    ContentType: "text/csv; charset=utf-8",
  }));
}

// Agrega un archivo de ventas nuevo (las ventas se SUMAN, nunca se reemplazan)
export async function agregarVentas(negocioId: string, nombreArchivo: string, filas: Fila[]) {
  await s3.send(new PutObjectCommand({
    Bucket: process.env.BUCKET_DATOS,
    Key: `${carpeta("ventas", negocioId)}${nombreArchivo}`,
    Body: aCsv(COLUMNAS.ventas, filas),
    ContentType: "text/csv; charset=utf-8",
  }));
}

// Cuenta las ventas y los días con ventas leyendo los archivos (sin Athena: es más rápido para el primer uso)
export async function resumenVentas(negocioId: string): Promise<{ ventas: number; dias: number }> {
  const llaves: string[] = [];
  let token: string | undefined;
  do {
    const lista = await s3.send(new ListObjectsV2Command({ Bucket: process.env.BUCKET_DATOS, Prefix: carpeta("ventas", negocioId), ContinuationToken: token }));
    for (const objeto of lista.Contents ?? []) if (objeto.Key) llaves.push(objeto.Key);
    token = lista.NextContinuationToken;
  } while (token && llaves.length < 300);
  const dias = new Set<string>();
  let ventas = 0;
  for (const llave of llaves.slice(0, 300)) {
    const respuesta = await s3.send(new GetObjectCommand({ Bucket: process.env.BUCKET_DATOS, Key: llave }));
    const filas = desdeCsv(await respuesta.Body!.transformToString("utf-8"));
    ventas += filas.length;
    for (const fila of filas) dias.add(fila.fecha);
  }
  return { ventas, dias: dias.size };
}

// Derecho de supresión (Ley 1581): borra TODOS los archivos del negocio en las 4 tablas
export async function borrarArchivosDelNegocio(negocioId: string): Promise<number> {
  let borrados = 0;
  for (const tabla of ["ventas", "productos", "clientes", "chats"] as Tabla[]) {
    let token: string | undefined;
    do {
      const lista = await s3.send(new ListObjectsV2Command({ Bucket: process.env.BUCKET_DATOS, Prefix: carpeta(tabla, negocioId), ContinuationToken: token }));
      const objetos = (lista.Contents ?? []).filter((o) => o.Key).map((o) => ({ Key: o.Key! }));
      if (objetos.length) {
        await s3.send(new DeleteObjectsCommand({ Bucket: process.env.BUCKET_DATOS, Delete: { Objects: objetos } }));
        borrados += objetos.length;
      }
      token = lista.NextContinuationToken;
    } while (token);
  }
  return borrados;
}

// Fecha de hoy en Colombia (AAAA-MM-DD)
export function hoyColombia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

// Domingo primero, porque así cuenta getUTCDay() (0 = domingo)
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
