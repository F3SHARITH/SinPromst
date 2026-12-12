// =====================================================================
// probar-api.mjs · Prueba las 4 rutas de la API contra docs/contrato.md
// ---------------------------------------------------------------------
// Uso (desde la raíz del proyecto, después de desplegar):
//   node scripts/probar-api.mjs
// También se puede pasar la URL a mano:
//   node scripts/probar-api.mjs https://xxxx.execute-api.us-east-2.amazonaws.com
// Lee la URL de amplify_outputs.json (lo crea "npx ampx sandbox").
// Cada prueba imprime ✅ o ❌; al final dice cuántas pasaron.
// =====================================================================

import { readFileSync } from "node:fs";

// 1. Averiguar la URL de la API
let url = process.argv[2];
if (!url) {
  try {
    url = JSON.parse(readFileSync("amplify_outputs.json", "utf8")).custom.api_url;
  } catch {
    console.error("No encontré amplify_outputs.json. Despliega primero o pasa la URL como argumento.");
    process.exit(1);
  }
}
url = url.replace(/\/$/, ""); // sin "/" al final
console.log(`Probando ${url}\n`);

let pasaron = 0;
let fallaron = 0;

// Hace una petición y devuelve { codigo, cuerpo }
async function pedir(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (cuerpo !== undefined) {
    opciones.headers["content-type"] = "application/json";
    opciones.body = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo);
  }
  const respuesta = await fetch(url + ruta, opciones);
  const texto = await respuesta.text();
  let datos = texto;
  try { datos = JSON.parse(texto); } catch { /* no era JSON */ }
  return { codigo: respuesta.status, cuerpo: datos };
}

// Registra el resultado de una prueba
function revisar(nombre, condicion, detalle = "") {
  if (condicion) { pasaron++; console.log(`✅ ${nombre}`); }
  else { fallaron++; console.log(`❌ ${nombre} ${detalle}`); }
}

// 2. GET /acciones → 200 con una lista de acciones
const acciones = await pedir("GET", "/acciones");
revisar("GET /acciones responde 200", acciones.codigo === 200, `(llegó ${acciones.codigo})`);
revisar("GET /acciones trae la lista 'acciones'", Array.isArray(acciones.cuerpo?.acciones));

// 3. POST /acciones/a1/hecha → 200, y luego GET /acciones la muestra como hecha
const hecha = await pedir("POST", "/acciones/a1/hecha", { nota: "Prueba automática" });
revisar("POST /acciones/a1/hecha responde 200", hecha.codigo === 200, `(llegó ${hecha.codigo}: ${JSON.stringify(hecha.cuerpo)})`);
const sinCuerpo = await pedir("POST", "/acciones/a2/hecha");
revisar("POST /acciones/a2/hecha SIN cuerpo también vale (la nota es opcional)", sinCuerpo.codigo === 200, `(llegó ${sinCuerpo.codigo})`);
const despues = await pedir("GET", "/acciones");
const a1 = despues.cuerpo?.acciones?.find((a) => a.id === "a1");
revisar("Después, GET /acciones muestra a1 con hecha = true", a1?.hecha === true);
const malo = await pedir("POST", "/acciones/xyz/hecha", {});
revisar("Un id que no existe responde 404", malo.codigo === 404, `(llegó ${malo.codigo})`);

// 4. GET /adn → 200 con hallazgos
const adn = await pedir("GET", "/adn");
revisar("GET /adn responde 200", adn.codigo === 200, `(llegó ${adn.codigo})`);
revisar("GET /adn trae 'hallazgos'", Array.isArray(adn.cuerpo?.hallazgos));

// 5. POST /analizar-chat → 200 con texto, 400 sin texto o con texto muy largo
const chat = await pedir("POST", "/analizar-chat", { texto: "Cliente: ¿cuánto vale el aceite?\nTienda: 32.000" });
revisar("POST /analizar-chat con texto responde 200", chat.codigo === 200, `(llegó ${chat.codigo})`);
const vacio = await pedir("POST", "/analizar-chat", { texto: "" });
revisar("POST /analizar-chat vacío responde 400", vacio.codigo === 400, `(llegó ${vacio.codigo})`);
const largo = await pedir("POST", "/analizar-chat", { texto: "a".repeat(5001) });
revisar("POST /analizar-chat con más de 5000 caracteres responde 400", largo.codigo === 400, `(llegó ${largo.codigo})`);
const noJson = await pedir("POST", "/analizar-chat", "esto no es json");
revisar("POST /analizar-chat con algo que no es JSON responde 400", noJson.codigo === 400, `(llegó ${noJson.codigo})`);

// 6. Resumen
console.log(`\nResultado: ${pasaron} pasaron, ${fallaron} fallaron.`);
process.exit(fallaron === 0 ? 0 : 1);
