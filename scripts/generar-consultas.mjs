// =====================================================================
// generar-consultas.mjs · Convierte backend/sql/*.sql en un archivo JS
// ---------------------------------------------------------------------
// Amplify empaqueta las Lambdas con esbuild, que SOLO incluye código
// (.js, .ts, .mjs). Los archivos .sql no viajan a AWS. Este script los
// copia dentro de backend/sql/consultas.mjs para que sí se empaqueten.
// Uso: npm run consultas   (correrlo cada vez que cambie un .sql)
// =====================================================================
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const CARPETA = "backend/sql";

// 1. Buscar todos los archivos .sql de la carpeta, en orden (01, 02, ...)
const archivos = readdirSync(CARPETA).filter((nombre) => nombre.endsWith(".sql")).sort();

// 2. Armar un objeto { "01_producto_se_agota.sql": "SELECT ...", ... }
const consultas = {};
for (const archivo of archivos) {
  consultas[archivo] = readFileSync(`${CARPETA}/${archivo}`, "utf8");
}

// 3. Escribirlo como un archivo JavaScript que la Lambda puede importar
const contenido = "// ARCHIVO GENERADO por scripts/generar-consultas.mjs: no lo edites a mano.\n"
  + `export const CONSULTAS_SQL = ${JSON.stringify(consultas, null, 2)};\n`;
writeFileSync(`${CARPETA}/consultas.mjs`, contenido);

console.log(`Listo: ${archivos.length} consultas copiadas en ${CARPETA}/consultas.mjs`);