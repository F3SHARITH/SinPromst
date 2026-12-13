// =====================================================================
// migrar-demo.mjs · Copia la tienda de demo a la carpeta "por negocio"
// ---------------------------------------------------------------------
// Desde "cada negocio, sus datos", Athena lee vendemas-n/<tabla>/negocio=<id>/.
// Este script copia los datos de demo que ya estaban en vendemas/<tabla>/
// a vendemas-n/<tabla>/negocio=demo/. NO borra los originales.
//   - productos y clientes quedan en UN archivo (productos.csv / clientes.csv),
//     porque la Caja y Cargar datos los leen y reescriben.
//   - a clientes se le agrega la columna "telefono" (vacía en la demo).
// Uso: npm run migrar-demo      (se puede correr varias veces: sobrescribe la copia)
// =====================================================================
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const BUCKET = "vendemas-datos-279837165025-20261212";
const s3 = new S3Client({ region: process.env.AWS_REGION || "us-east-2" });

async function leer(llave) {
  const respuesta = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: llave }));
  return (await respuesta.Body.transformToString("utf-8")).replace(/\r\n/g, "\n");
}

async function escribir(llave, texto, tipo) {
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: llave, Body: texto, ContentType: tipo }));
  console.log(`  ✔ ${llave} (${texto.split("\n").filter(Boolean).length} líneas)`);
}

console.log("Copiando la tienda de demo a vendemas-n/<tabla>/negocio=demo/ …");

// 1. Ventas y productos: tal cual
await escribir("vendemas-n/ventas/negocio=demo/ventas.csv", await leer("vendemas/ventas/ventas.csv"), "text/csv; charset=utf-8");
await escribir("vendemas-n/productos/negocio=demo/productos.csv", await leer("vendemas/productos/productos.csv"), "text/csv; charset=utf-8");

// 2. Clientes: se agrega la columna "telefono" al final (vacía)
const clientes = (await leer("vendemas/clientes/clientes.csv")).split("\n").filter(Boolean)
  .map((linea, i) => (i === 0 ? `${linea},telefono` : `${linea},`));
await escribir("vendemas-n/clientes/negocio=demo/clientes.csv", `${clientes.join("\n")}\n`, "text/csv; charset=utf-8");

// 3. Chats: tal cual
await escribir("vendemas-n/chats/negocio=demo/chats.jsonl", await leer("vendemas/chats/chats.jsonl"), "application/json");

console.log("Listo. Los originales en vendemas/ no se tocaron.");
