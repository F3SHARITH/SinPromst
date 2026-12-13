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

// Token de la sesión con la que se hacen las peticiones (se cambia según el rol que se prueba)
let tokenActual = "";

// Hace una petición y devuelve { codigo, cuerpo }. Si hay sesión, manda el token de Cognito.
async function pedir(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (tokenActual) opciones.headers.authorization = tokenActual;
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

// Inicia sesión con una cuenta demo y devuelve su token (o "" si falla)
async function entrarComo(rol) {
  tokenActual = "";
  const respuesta = await pedir("POST", "/demo/entrar", { rol });
  return respuesta.codigo === 200 ? respuesta.cuerpo.id_token : "";
}

// 1b. Login y roles
const sinLogin = await pedir("GET", "/acciones");
revisar("Sin iniciar sesión, GET /acciones responde 401", sinLogin.codigo === 401, `(llegó ${sinLogin.codigo})`);
const rolMalo = await pedir("POST", "/demo/entrar", { rol: "jefe" });
revisar("POST /demo/entrar con un rol inválido responde 400", rolMalo.codigo === 400, `(llegó ${rolMalo.codigo})`);

const tokenColaborador = await entrarComo("colaborador");
revisar("Entrar como colaborador devuelve un token", Boolean(tokenColaborador));
tokenActual = tokenColaborador;
const equipoColab = await pedir("GET", "/equipo");
revisar("El colaborador recibe 403 en GET /equipo (solo administradores)", equipoColab.codigo === 403, `(llegó ${equipoColab.codigo})`);

const tokenAdmin = await entrarComo("administrador");
revisar("Entrar como administrador devuelve un token", Boolean(tokenAdmin));
tokenActual = tokenAdmin;
const equipoAdmin = await pedir("GET", "/equipo");
revisar("El administrador ve el equipo (GET /equipo responde 200)", equipoAdmin.codigo === 200 && Array.isArray(equipoAdmin.cuerpo?.personas), `(llegó ${equipoAdmin.codigo})`);

// El resto de las pruebas se hace con la sesión del administrador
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
