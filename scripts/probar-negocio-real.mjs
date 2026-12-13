// =====================================================================
// probar-negocio-real.mjs · Prueba de punta a punta con un negocio REAL
// ---------------------------------------------------------------------
// Demuestra que "cada negocio ve solo sus datos":
//   1. crea un negocio temporal VACÍO con un administrador y un colaborador
//      (correos @sinpromst.example: Cognito no envía correos, la clave la pone el script)
//   2. revisa que NO ve nada de la tienda de demo (aislamiento)
//   3. carga productos y clientes, vende en la Caja, carga ventas
//   4. revisa inventario, reportes, roles y "Borrar mis datos"
//   5. borra el negocio y los usuarios de prueba (no deja basura)
// Uso: npm run probar-real      (tarda 1 a 2 minutos: usa Athena de verdad)
// =====================================================================

import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  CognitoIdentityProviderClient, AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminDeleteUserCommand,
  AdminGetUserCommand, AdminSetUserPasswordCommand, InitiateAuthCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";

const salidas = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const url = salidas.custom.api_url.replace(/\/$/, "");
const region = salidas.auth.aws_region;
const cognito = new CognitoIdentityProviderClient({ region });
const dynamoBase = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(dynamoBase);

let pasaron = 0;
let fallaron = 0;
function revisar(nombre, condicion, detalle = "") {
  if (condicion) { pasaron++; console.log(`✅ ${nombre}`); } else { fallaron++; console.log(`❌ ${nombre} ${detalle}`); }
}
async function pedir(token, metodo, ruta, cuerpo) {
  const respuesta = await fetch(url + ruta, {
    method: metodo,
    headers: { authorization: token, ...(cuerpo ? { "content-type": "application/json" } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await respuesta.text();
  let datos = texto;
  try { datos = JSON.parse(texto); } catch { /* no era JSON */ }
  return { codigo: respuesta.status, cuerpo: datos };
}
async function buscarTabla(nombreCorto) {
  const lista = await dynamoBase.send(new ListTablesCommand({}));
  const tabla = (lista.TableNames ?? []).find((t) => t.includes(nombreCorto));
  if (!tabla) throw new Error(`No encontré ${nombreCorto}`);
  return tabla;
}
const azar = (n) => [...randomBytes(n)].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
const haceDias = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(Date.now() - n * 86400000));

// ---------- 1. Negocio temporal y sus usuarios ----------
const tablaNegocios = await buscarTabla("TablaNegocios");
const tablaMiembros = await buscarTabla("TablaMiembros");
const negocioId = `n-${azar(8)}`;
const nombreNegocio = `Prueba aislamiento ${azar(4)}`;
const usuarios = {
  administrador: { correo: `prueba-admin-${azar(6)}@sinpromst.example`, grupo: "administradores" },
  colaborador: { correo: `prueba-colab-${azar(6)}@sinpromst.example`, grupo: "colaboradores" },
  plataforma: { correo: `prueba-vendemas-${azar(6)}@sinpromst.example`, grupo: "plataforma" },
};
const extras = {}; // lo que crea la prueba de "aprobar negocio" (se borra al final)
console.log(`Negocio temporal: ${nombreNegocio} (${negocioId})\n`);
await dynamo.send(new PutCommand({ TableName: tablaNegocios, Item: { negocio_id: negocioId, nombre: nombreNegocio, tipo: "tienda", sedes: 1, estado: "prueba", creadoEn: new Date().toISOString() } }));
for (const [rol, u] of Object.entries(usuarios)) {
  u.clave = `Pr!${azar(10)}A9`; // solo vive en la memoria de este script
  const creado = await cognito.send(new AdminCreateUserCommand({
    UserPoolId: salidas.auth.user_pool_id, Username: u.correo, MessageAction: "SUPPRESS",
    UserAttributes: [{ Name: "email", Value: u.correo }, { Name: "email_verified", Value: "true" }],
  }));
  u.sub = creado.User.Attributes.find((a) => a.Name === "sub").Value;
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId: salidas.auth.user_pool_id, Username: u.correo, Password: u.clave, Permanent: true }));
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: salidas.auth.user_pool_id, Username: u.correo, GroupName: u.grupo }));
  // El equipo VendeMás no pertenece a ningún negocio
  const fila = rol === "plataforma" ? { sub: u.sub, rol, correo: u.correo, estado: "activo" } : { sub: u.sub, negocio_id: negocioId, rol, correo: u.correo, estado: "activo" };
  await dynamo.send(new PutCommand({ TableName: tablaMiembros, Item: fila }));
  const sesion = await cognito.send(new InitiateAuthCommand({
    AuthFlow: "USER_PASSWORD_AUTH", ClientId: salidas.auth.user_pool_client_id, AuthParameters: { USERNAME: u.correo, PASSWORD: u.clave },
  }));
  u.token = sesion.AuthenticationResult.IdToken;
}
const admin = usuarios.administrador.token;
const colab = usuarios.colaborador.token;
const plataforma = usuarios.plataforma.token;

try {
  // ---------- 2. Negocio vacío: nada de la demo ----------
  const yo = await pedir(admin, "GET", "/yo");
  revisar("Real · GET /yo: su negocio, no la demo", yo.cuerpo?.negocio_id === negocioId && yo.cuerpo?.es_demo === false && yo.cuerpo?.negocio_nombre === nombreNegocio, `(${JSON.stringify(yo.cuerpo)})`);
  revisar("Real · todavía no ha aceptado los términos (el modal le aparecerá)", yo.cuerpo?.terminos?.aceptada === false);
  const acciones = await pedir(admin, "GET", "/acciones");
  revisar("Aislamiento · negocio nuevo: 0 acciones (no ve las de la demo)", acciones.codigo === 200 && acciones.cuerpo?.acciones?.length === 0, `(llegó ${acciones.codigo}: ${JSON.stringify(acciones.cuerpo).slice(0, 160)})`);
  const productos0 = await pedir(admin, "GET", "/productos");
  revisar("Aislamiento · negocio nuevo: 0 productos", productos0.cuerpo?.productos?.length === 0, `(${productos0.cuerpo?.productos?.length})`);
  const clientes0 = await pedir(admin, "GET", "/clientes");
  revisar("Aislamiento · negocio nuevo: sin clientes perdidos ni mejores", clientes0.cuerpo?.perdidos?.length === 0 && clientes0.cuerpo?.mejores?.length === 0, `(${JSON.stringify(clientes0.cuerpo).slice(0, 120)})`);
  const adn0 = await pedir(admin, "GET", "/adn");
  revisar("Aislamiento · ADN sin chats lo dice (sin_datos), no muestra los de la demo", adn0.cuerpo?.sin_datos === true && adn0.cuerpo?.chats_analizados === 0, `(${JSON.stringify(adn0.cuerpo).slice(0, 120)})`);
  const negocio0 = await pedir(admin, "GET", "/negocio");
  revisar("Real · Mi negocio empieza vacío (configurado = false), sin datos de ejemplo", negocio0.cuerpo?.configurado === false && negocio0.cuerpo?.horario === "" && negocio0.cuerpo?.es_ejemplo === false);
  const asistente0 = await pedir(admin, "POST", "/asistente/responder", { mensaje: "¿Hacen domicilio?" });
  revisar("Real · sin datos del negocio, el asistente NO inventa: pasa a una persona", asistente0.cuerpo?.decision === "paso_a_persona", `(${asistente0.cuerpo?.decision})`);
  const estado0 = await pedir(admin, "GET", "/negocio/estado");
  // Este negocio de prueba ya tiene colaborador: solo el paso "equipo" está hecho (1 de 5)
  const hechos = (estado0.cuerpo?.pasos ?? []).filter((p) => p.hecho).map((p) => p.id);
  revisar("Real · la guía de primer uso: solo 'equipo' hecho (no hay productos, clientes ni ventas)", hechos.join() === "equipo" && estado0.cuerpo?.dias_con_ventas === 0, `(${hechos})`);

  // ---------- 3. Carga de datos reales ----------
  const productos = [
    { producto_id: "R01", nombre: "Café molido 250 g", categoria: "Despensa", costo: "6000", precio: "8500", inventario_actual: "20" },
    { producto_id: "R02", nombre: "Leche entera 1 L", categoria: "Lácteos", costo: "3100", precio: "4200", inventario_actual: "30" },
    { producto_id: "R03", nombre: "Pan, mantequilla", categoria: "Panadería", costo: "1500", precio: "2500", inventario_actual: "3" },
  ];
  const cargaP = await pedir(admin, "POST", "/subir-ventas", { modo: "confirmar", tipo: "productos", filas: productos });
  revisar("Real · cargar 3 productos (uno con coma en el nombre)", cargaP.cuerpo?.guardadas === 3, `(${JSON.stringify(cargaP.cuerpo).slice(0, 160)})`);
  const cargaC = await pedir(admin, "POST", "/subir-ventas", { modo: "confirmar", tipo: "clientes", filas: [
    { cliente_id: "K1", nombre: "Cliente Real Uno", barrio: "Centro", telefono: "3000000001" },
    { cliente_id: "K2", nombre: "Cliente Real Dos", barrio: "Norte", telefono: "" },
  ] });
  revisar("Real · cargar 2 clientes", cargaC.cuerpo?.guardadas === 2, `(${JSON.stringify(cargaC.cuerpo).slice(0, 160)})`);
  const lista = await pedir(admin, "GET", "/productos");
  revisar("Aislamiento · ve SOLO sus 3 productos (ninguno de la demo)", lista.cuerpo?.productos?.length === 3 && lista.cuerpo.productos.every((p) => p.producto_id.startsWith("R")), `(${lista.cuerpo?.productos?.map((p) => p.producto_id)})`);
  revisar("Real · el nombre con coma se guardó completo", lista.cuerpo?.productos?.some((p) => p.nombre === "Pan, mantequilla"));

  // Caja: vende el colaborador
  const venta = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R01", cantidad: 2 }, { producto_id: "R02", cantidad: 1 }], cliente_id: "K1", canal: "local" });
  revisar("Real · el colaborador vende en la Caja (2 cafés + 1 leche = $21.200)", venta.codigo === 201 && venta.cuerpo?.total === 21200 && !venta.cuerpo?.modo_demo, `(llegó ${venta.codigo}: ${JSON.stringify(venta.cuerpo).slice(0, 160)})`);
  const despuesVenta = await pedir(admin, "GET", "/productos");
  revisar("Real · el inventario bajó: café 20 → 18, leche 30 → 29", despuesVenta.cuerpo?.productos?.find((p) => p.producto_id === "R01")?.inventario_actual === 18 && despuesVenta.cuerpo?.productos?.find((p) => p.producto_id === "R02")?.inventario_actual === 29);
  const sinStock = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R03", cantidad: 4 }] });
  revisar("Real · no deja vender más pan del que hay (quedan 3 → 409)", sinStock.codigo === 409, `(llegó ${sinStock.codigo})`);

  // Retirar un producto: sale de la Caja, no se vende, y se puede reactivar
  const retirado = await pedir(admin, "PUT", "/productos/R03", { activo: false });
  revisar("Real · el administrador retira el pan (activo = false)", retirado.codigo === 200 && retirado.cuerpo?.producto?.activo === false, `(llegó ${retirado.codigo}: ${JSON.stringify(retirado.cuerpo).slice(0, 160)})`);
  const listaColab = await pedir(colab, "GET", "/productos");
  revisar("Real · el colaborador ya NO ve el pan retirado en la Caja", listaColab.cuerpo?.productos?.length === 2 && !listaColab.cuerpo.productos.some((p) => p.producto_id === "R03"), `(${listaColab.cuerpo?.productos?.map((p) => p.producto_id)})`);
  const ventaRetirado = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R03", cantidad: 1 }] });
  revisar("Real · no se puede vender un producto retirado (400)", ventaRetirado.codigo === 400 && /retirado/.test(ventaRetirado.cuerpo?.error ?? ""), `(llegó ${ventaRetirado.codigo}: ${JSON.stringify(ventaRetirado.cuerpo)})`);
  const listaAdmin = await pedir(admin, "GET", "/productos");
  revisar("Real · el administrador sigue viendo el pan (como retirado)", listaAdmin.cuerpo?.productos?.find((p) => p.producto_id === "R03")?.activo === false);
  const reactivado = await pedir(admin, "PUT", "/productos/R03", { activo: true });
  revisar("Real · reactivar el pan lo devuelve a la Caja", reactivado.codigo === 200 && reactivado.cuerpo?.producto?.activo === true, `(llegó ${reactivado.codigo})`);
  const activoMalo = await pedir(admin, "PUT", "/productos/R03", { activo: "quizas" });
  revisar("Real · 'activo' que no es true/false responde 400", activoMalo.codigo === 400, `(llegó ${activoMalo.codigo})`);

  // Ventas históricas por Excel (las de días anteriores)
  const historicas = [1, 2, 3, 4, 5].map((n) => ({ venta_id: `H${n}`, fecha: haceDias(n), cliente_id: n % 2 ? "K1" : "K2", producto_id: "R02", cantidad: "1", precio_unitario: "4200", canal: "whatsapp" }));
  const cargaV = await pedir(admin, "POST", "/subir-ventas", { modo: "confirmar", tipo: "ventas", filas: historicas });
  revisar("Real · cargar 5 ventas de días anteriores", cargaV.cuerpo?.guardadas === 5, `(${JSON.stringify(cargaV.cuerpo).slice(0, 200)})`);

  // ---------- 4. Reportes, roles y borrado ----------
  const reporte = await pedir(admin, "GET", "/reportes/ventas");
  const deHoy = reporte.cuerpo?.dias?.find((d) => d.dia === hoy);
  revisar("Real · el reporte (Athena) trae la venta de la Caja de hoy: $21.200", deHoy?.total === 21200, `(${JSON.stringify(reporte.cuerpo).slice(0, 200)})`);
  revisar("Real · el reporte tiene 6 días con ventas (hoy + 5 cargados)", reporte.cuerpo?.dias?.length === 6, `(${reporte.cuerpo?.dias?.length})`);
  const equipo = await pedir(admin, "GET", "/equipo");
  revisar("Real · el equipo muestra SOLO las 2 personas de este negocio", equipo.cuerpo?.personas?.length === 2, `(${equipo.cuerpo?.personas?.length})`);
  const subirColab = await pedir(colab, "POST", "/subir-ventas", { modo: "validar", tipo: "productos", filas: productos });
  revisar("Real · el colaborador NO puede cargar datos (403)", subirColab.codigo === 403, `(llegó ${subirColab.codigo})`);
  const terminos = await pedir(admin, "POST", "/terminos/aceptar", { version: yo.cuerpo?.terminos?.version_vigente });
  const yo2 = await pedir(admin, "GET", "/yo");
  revisar("Real · aceptar los términos queda guardado (versión y fecha)", terminos.codigo === 200 && yo2.cuerpo?.terminos?.aceptada === true);

  // La demo no ve nada de este negocio
  const demo = await (await fetch(`${url}/demo/entrar`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rol: "administrador" }) })).json();
  const productosDemo = await pedir(demo.id_token, "GET", "/productos");
  revisar("Aislamiento · la demo NO ve los productos del negocio real", productosDemo.cuerpo?.productos?.length === 30 && !productosDemo.cuerpo.productos.some((p) => p.producto_id.startsWith("R0")));

  const borrarMal = await pedir(admin, "DELETE", "/negocio/datos", { confirmacion: "otro nombre" });
  revisar("Borrar mis datos · con el nombre equivocado no borra (400)", borrarMal.codigo === 400, `(llegó ${borrarMal.codigo})`);
  const borrar = await pedir(admin, "DELETE", "/negocio/datos", { confirmacion: nombreNegocio });
  revisar("Borrar mis datos · con el nombre exacto borra todo", borrar.codigo === 200 && borrar.cuerpo?.archivos >= 4, `(llegó ${borrar.codigo}: ${JSON.stringify(borrar.cuerpo)})`);
  const vacio = await pedir(admin, "GET", "/productos");
  revisar("Borrar mis datos · después, el negocio queda vacío", vacio.cuerpo?.productos?.length === 0);

  // ---------- 4b. Equipo VendeMás: aprobar un negocio nuevo ----------
  const accionesPlataforma = await pedir(plataforma, "GET", "/acciones");
  revisar("Plataforma · el equipo VendeMás NO ve acciones ni ventas de ningún negocio (403)", accionesPlataforma.codigo === 403, `(llegó ${accionesPlataforma.codigo})`);
  extras.correoDueno = `prueba-dueno-${azar(6)}@sinpromst.example`;
  await fetch(`${url}/solicitudes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nombre: "Dueño de prueba", negocio: "Negocio aprobado de prueba", tipo: "minimercado", correo: extras.correoDueno, sedes: 2, acepta_terminos: true }) });
  const solicitudes = await pedir(plataforma, "GET", "/solicitudes");
  const mia = solicitudes.cuerpo?.solicitudes?.find((x) => x.correo === extras.correoDueno);
  extras.solicitudId = mia?.id;
  revisar("Plataforma · ve la solicitud nueva como pendiente", solicitudes.codigo === 200 && mia?.estado === "pendiente", `(llegó ${solicitudes.codigo})`);
  const aprobada = await pedir(plataforma, "POST", `/solicitudes/${mia?.id}/aprobar`);
  extras.negocioAprobado = aprobada.cuerpo?.negocio_id;
  revisar("Plataforma · aprobar crea el negocio y a su dueño (201)", aprobada.codigo === 201 && /^n-[a-z0-9]{8}$/.test(aprobada.cuerpo?.negocio_id ?? ""), `(llegó ${aprobada.codigo}: ${JSON.stringify(aprobada.cuerpo)})`);
  const otraVez = await pedir(plataforma, "POST", `/solicitudes/${mia?.id}/aprobar`);
  revisar("Plataforma · no se puede aprobar dos veces (409)", otraVez.codigo === 409, `(llegó ${otraVez.codigo})`);
  const negocios = await pedir(plataforma, "GET", "/plataforma/negocios");
  revisar("Plataforma · el negocio aprobado aparece en la lista", negocios.cuerpo?.negocios?.some((n) => n.negocio_id === extras.negocioAprobado && n.nombre === "Negocio aprobado de prueba"));
} finally {
  // ---------- 5. Limpieza: no dejar usuarios ni negocios de prueba ----------
  for (const u of Object.values(usuarios)) {
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: salidas.auth.user_pool_id, Username: u.correo })).catch(() => {});
    await dynamo.send(new DeleteCommand({ TableName: tablaMiembros, Key: { sub: u.sub } })).catch(() => {});
  }
  await dynamo.send(new DeleteCommand({ TableName: tablaNegocios, Key: { negocio_id: negocioId } })).catch(() => {});
  if (extras.negocioAprobado) {
    // El dueño que creó "aprobar": su usuario, su fila, su negocio y la solicitud
    const dueno = await cognito.send(new AdminGetUserCommand({ UserPoolId: salidas.auth.user_pool_id, Username: extras.correoDueno })).catch(() => null);
    const subDueno = dueno?.UserAttributes?.find((a) => a.Name === "sub")?.Value;
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: salidas.auth.user_pool_id, Username: extras.correoDueno })).catch(() => {});
    if (subDueno) await dynamo.send(new DeleteCommand({ TableName: tablaMiembros, Key: { sub: subDueno } })).catch(() => {});
    await dynamo.send(new DeleteCommand({ TableName: tablaNegocios, Key: { negocio_id: extras.negocioAprobado } })).catch(() => {});
  }
  if (extras.solicitudId) {
    await dynamo.send(new DeleteCommand({ TableName: await buscarTabla("TablaSolicitudes"), Key: { id: extras.solicitudId } })).catch(() => {});
  }
  console.log("\n(Se borraron el negocio y los usuarios de prueba)");
}

console.log(`\nResultado: ${pasaron} pasaron, ${fallaron} fallaron.`);
process.exit(fallaron === 0 ? 0 : 1);
