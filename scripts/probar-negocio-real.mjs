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
import { DynamoDBDocumentClient, DeleteCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";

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
  // Términos exigidos por la API: sin aceptarlos no se puede GUARDAR (aunque alguien salte la pantalla)
  const sinTerminos = await pedir(admin, "POST", "/caja/turno/abrir", { base: 1000 });
  revisar("Términos · sin aceptarlos, la API no deja guardar (403 TERMINOS_PENDIENTES)", sinTerminos.codigo === 403 && sinTerminos.cuerpo?.codigo === "TERMINOS_PENDIENTES", `(llegó ${sinTerminos.codigo}: ${JSON.stringify(sinTerminos.cuerpo)})`);
  const sinAceptarValidar = await pedir(admin, "POST", "/subir-ventas", { modo: "validar", tipo: "clientes", filas: [{ cliente_id: "X1", nombre: "Validar" }] });
  revisar("Términos · revisar un archivo se puede aunque falten (modo validar)", sinAceptarValidar.codigo === 200, `(llegó ${sinAceptarValidar.codigo})`);
  const vigente = yo.cuerpo?.terminos?.version_vigente;
  await pedir(admin, "POST", "/terminos/aceptar", { version: vigente });
  await pedir(colab, "POST", "/terminos/aceptar", { version: vigente });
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

  // Caja: sin abrir la caja no se vende
  const sinTurno = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R01", cantidad: 1 }] });
  revisar("Caja · sin caja abierta no se puede vender (409)", sinTurno.codigo === 409 && /abre la caja/i.test(sinTurno.cuerpo?.error ?? ""), `(llegó ${sinTurno.codigo}: ${JSON.stringify(sinTurno.cuerpo)})`);
  const abierto = await pedir(colab, "POST", "/caja/turno/abrir", { base: 50000 });
  revisar("Caja · el empleado abre la caja con $50.000 de base", abierto.codigo === 201 && abierto.cuerpo?.turno?.base === 50000, `(llegó ${abierto.codigo}: ${JSON.stringify(abierto.cuerpo).slice(0, 160)})`);
  const segundaCaja = await pedir(admin, "POST", "/caja/turno/abrir", { base: 1 });
  revisar("Caja · no se puede abrir una segunda caja (409)", segundaCaja.codigo === 409, `(llegó ${segundaCaja.codigo})`);
  const salarioColab = await pedir(colab, "POST", "/caja/movimientos", { tipo: "salida", categoria: "salario", valor: 10000 });
  revisar("Caja · el empleado NO puede registrar salarios (403)", salarioColab.codigo === 403, `(llegó ${salarioColab.codigo})`);
  const proveedor = await pedir(colab, "POST", "/caja/movimientos", { tipo: "salida", categoria: "proveedor", valor: 8000, descripcion: "Pan del día" });
  revisar("Caja · el empleado paga $8.000 a un proveedor", proveedor.codigo === 201 && proveedor.cuerpo?.turno?.salidas === 8000, `(llegó ${proveedor.codigo}: ${JSON.stringify(proveedor.cuerpo).slice(0, 160)})`);

  // Caja: vende el colaborador (en efectivo)
  const venta = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R01", cantidad: 2 }, { producto_id: "R02", cantidad: 1 }], cliente_id: "K1", canal: "local", medio_pago: "efectivo" });
  revisar("Real · el colaborador vende en la Caja (2 cafés + 1 leche = $21.200)", venta.codigo === 201 && venta.cuerpo?.total === 21200 && !venta.cuerpo?.modo_demo, `(llegó ${venta.codigo}: ${JSON.stringify(venta.cuerpo).slice(0, 160)})`);
  const despuesVenta = await pedir(admin, "GET", "/productos");
  revisar("Real · el inventario bajó: café 20 → 18, leche 30 → 29", despuesVenta.cuerpo?.productos?.find((p) => p.producto_id === "R01")?.inventario_actual === 18 && despuesVenta.cuerpo?.productos?.find((p) => p.producto_id === "R02")?.inventario_actual === 29);
  const sinStock = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R03", cantidad: 4 }] });
  revisar("Real · no deja vender más pan del que hay (quedan 3 → 409)", sinStock.codigo === 409, `(llegó ${sinStock.codigo})`);
  const ventaNequi = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "R03", cantidad: 1 }], medio_pago: "nequi" });
  revisar("Caja · una venta por Nequi se registra aparte del efectivo", ventaNequi.codigo === 201 && ventaNequi.cuerpo?.medio_pago === "nequi", `(llegó ${ventaNequi.codigo})`);
  const turnoAhora = await pedir(colab, "GET", "/caja/turno");
  const t = turnoAhora.cuerpo?.turno;
  revisar("Caja · el turno suma: efectivo $21.200, esperado = 50.000 + 21.200 − 8.000 = $63.200", t?.ventas?.efectivo === 21200 && t?.ventas?.nequi > 0 && t?.efectivo_esperado === 63200, `(${JSON.stringify(t).slice(0, 220)})`);
  const cierre = await pedir(colab, "POST", "/caja/turno/cerrar", { contado: 63000, nota: "prueba" });
  revisar("Caja · al cerrar con $63.000 contados, faltan $200 (diferencia −200)", cierre.codigo === 200 && cierre.cuerpo?.turno?.diferencia === -200, `(llegó ${cierre.codigo}: ${JSON.stringify(cierre.cuerpo).slice(0, 200)})`);
  const historialColab = await pedir(colab, "GET", "/caja/turnos");
  revisar("Caja · el empleado NO ve el historial de cierres (403)", historialColab.codigo === 403, `(llegó ${historialColab.codigo})`);
  const historial = await pedir(admin, "GET", "/caja/turnos");
  revisar("Caja · el dueño ve el cierre con su diferencia", historial.cuerpo?.turnos?.[0]?.diferencia === -200, `(${JSON.stringify(historial.cuerpo).slice(0, 200)})`);
  await pedir(admin, "POST", "/caja/turno/abrir", { base: 0 }); // deja la caja abierta para las ventas de abajo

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
  revisar("Real · el reporte (Athena) trae las ventas de la Caja de hoy ($21.200 en efectivo + la de Nequi)", deHoy?.total === 21200 + (ventaNequi.cuerpo?.total ?? 0), `(${JSON.stringify(reporte.cuerpo).slice(0, 200)})`);
  revisar("Real · el reporte tiene 6 días con ventas (hoy + 5 cargados)", reporte.cuerpo?.dias?.length === 6, `(${reporte.cuerpo?.dias?.length})`);

  // Plantilla avanzada: un SERVICIO con campos nuevos (sin existencias) y validaciones
  const cargaS = await pedir(admin, "POST", "/subir-ventas", { modo: "confirmar", tipo: "productos", filas: [
    { producto_id: "S01", nombre: "Domicilio cercano", tipo: "servicio", costo: "0", precio: "2000", inventario_actual: "", duracion_minutos: "20", unidad_medida: "sesion", proveedor: "Mensajero propio" },
    { producto_id: "R09", nombre: "Producto con código malo", costo: "1", precio: "2", inventario_actual: "1", codigo_barras: "123" },
  ] });
  revisar("Plantilla · el servicio se guarda y el código de barras malo se rechaza", cargaS.cuerpo?.guardadas === 1 && /codigo_barras/.test(JSON.stringify(cargaS.cuerpo?.errores ?? "")), `(${JSON.stringify(cargaS.cuerpo).slice(0, 200)})`);
  const servicioColab = (await pedir(colab, "GET", "/productos")).cuerpo?.productos?.find((p) => p.producto_id === "S01");
  revisar("Plantilla · el empleado ve el servicio sin existencias, sin costo y sin proveedor", servicioColab?.tipo === "servicio" && servicioColab?.inventario_actual === null && !("costo" in servicioColab) && !("proveedor" in servicioColab), `(${JSON.stringify(servicioColab)})`);
  const servicioAdmin = (await pedir(admin, "GET", "/productos")).cuerpo?.productos?.find((p) => p.producto_id === "S01");
  revisar("Plantilla · el dueño sí ve el proveedor", servicioAdmin?.proveedor === "Mensajero propio", `(${JSON.stringify(servicioAdmin)})`);
  const ventaServicio = await pedir(colab, "POST", "/caja/venta", { items: [{ producto_id: "S01", cantidad: 3 }], medio_pago: "efectivo" });
  revisar("Plantilla · un servicio se vende sin descontar existencias", ventaServicio.codigo === 201 && ventaServicio.cuerpo?.items?.[0]?.quedan === null, `(llegó ${ventaServicio.codigo}: ${JSON.stringify(ventaServicio.cuerpo).slice(0, 160)})`);

  // Conectar mi caja: llave API para que otra caja envíe ventas sola
  const integracionColab = await pedir(colab, "GET", "/integracion");
  revisar("Integración · el empleado NO puede ver ni crear la llave (403)", integracionColab.codigo === 403, `(llegó ${integracionColab.codigo})`);
  const llave = (await pedir(admin, "POST", "/integracion/llave")).cuerpo?.llave ?? "";
  revisar("Integración · el dueño crea una llave (se muestra una sola vez)", /^vm_/.test(llave));
  const enviarConLlave = (k, cuerpo) => fetch(`${url}/integracion/ventas`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": k }, body: JSON.stringify(cuerpo) })
    .then(async (r) => ({ codigo: r.status, cuerpo: await r.json().catch(() => null) }));
  const externa = await enviarConLlave(llave, { ventas: [
    { venta_id: "EXT1", fecha: "2026-12-10", producto_id: "R02", cantidad: 2, precio_unitario: 4200, medio_pago: "tarjeta" },
    { venta_id: "EXT2", fecha: "2026-12-10", producto_id: "NO-EXISTE", cantidad: 1, precio_unitario: 100 },
  ] });
  revisar("Integración · la caja externa envía 2 ventas: 1 se guarda y la del producto inexistente se rechaza", externa.codigo === 201 && externa.cuerpo?.guardadas === 1 && externa.cuerpo?.errores?.length === 1, `(llegó ${externa.codigo}: ${JSON.stringify(externa.cuerpo).slice(0, 200)})`);
  const llaveFalsa = await enviarConLlave("vm_" + "x".repeat(43), { ventas: [{ venta_id: "EXT3" }] });
  revisar("Integración · una llave falsa responde 401", llaveFalsa.codigo === 401, `(llegó ${llaveFalsa.codigo})`);
  const estadoInt = await pedir(admin, "GET", "/integracion");
  revisar("Integración · el estado cuenta 1 venta recibida y nunca muestra la llave", estadoInt.cuerpo?.activa === true && estadoInt.cuerpo?.ventas_recibidas === 1 && !JSON.stringify(estadoInt.cuerpo).includes(llave), `(${JSON.stringify(estadoInt.cuerpo)})`);
  await pedir(admin, "DELETE", "/integracion/llave");
  const llaveBorrada = await enviarConLlave(llave, { ventas: [{ venta_id: "EXT4", fecha: "2026-12-10", producto_id: "R02", cantidad: 1, precio_unitario: 4200 }] });
  revisar("Integración · después de desconectar, la llave vieja ya no sirve (401)", llaveBorrada.codigo === 401, `(llegó ${llaveBorrada.codigo})`);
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
  await fetch(`${url}/solicitudes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nombre: "Dueño de prueba", negocio: "Negocio aprobado de prueba", tipo: "minimercado", correo: extras.correoDueno, sedes: 2, acepta_terminos: true, celular: "3001234567", ciudad: "Cali", direccion: "Carrera 5 # 10-20" }) });
  const solicitudes = await pedir(plataforma, "GET", "/solicitudes");
  const mia = solicitudes.cuerpo?.solicitudes?.find((x) => x.correo === extras.correoDueno);
  extras.solicitudId = mia?.id;
  revisar("Plataforma · ve la solicitud nueva como pendiente", solicitudes.codigo === 200 && mia?.estado === "pendiente", `(llegó ${solicitudes.codigo})`);
  revisar("Requisitos · el Admin ve por qué no entró sola (correo de prueba) y la ciudad", /prueba/i.test(mia?.motivo_revision ?? "") && mia?.ciudad === "Cali", `(${JSON.stringify(mia).slice(0, 220)})`);
  const aprobada = await pedir(plataforma, "POST", `/solicitudes/${mia?.id}/aprobar`);
  extras.negocioAprobado = aprobada.cuerpo?.negocio_id;
  revisar("Plataforma · aprobar crea el negocio y a su dueño (201)", aprobada.codigo === 201 && /^n-[a-z0-9]{8}$/.test(aprobada.cuerpo?.negocio_id ?? ""), `(llegó ${aprobada.codigo}: ${JSON.stringify(aprobada.cuerpo)})`);
  const otraVez = await pedir(plataforma, "POST", `/solicitudes/${mia?.id}/aprobar`);
  revisar("Plataforma · no se puede aprobar dos veces (409)", otraVez.codigo === 409, `(llegó ${otraVez.codigo})`);
  const negocios = await pedir(plataforma, "GET", "/plataforma/negocios");
  // PQR: el dueño real reporta una falla con captura y el Admin VendeMás la atiende
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="; // 1×1 px
  const miPqr = await pedir(admin, "POST", "/pqr", { tipo: "falla", modulo: "caja", descripcion: "Prueba automática: la caja no abre en el celular.", captura: { base64: png } });
  revisar("PQR · el dueño envía una falla con captura y recibe radicado", miPqr.codigo === 201 && /^PQR-/.test(miPqr.cuerpo?.radicado ?? ""), `(llegó ${miPqr.codigo}: ${JSON.stringify(miPqr.cuerpo).slice(0, 160)})`);
  const mias = await pedir(admin, "GET", "/pqr/mias");
  revisar("PQR · aparece en 'Mis PQR' del dueño", mias.cuerpo?.pqr?.some((p) => p.radicado === miPqr.cuerpo?.radicado));
  const resumenPqr = await pedir(plataforma, "GET", "/pqr/resumen");
  revisar("PQR · el Admin VendeMás recibe el aviso: la PQR nueva cuenta en 'por atender'", resumenPqr.codigo === 200 && resumenPqr.cuerpo?.por_atender >= 1 && resumenPqr.cuerpo?.recibidas >= 1, `(${JSON.stringify(resumenPqr.cuerpo)})`);
  const todasPqr = await pedir(plataforma, "GET", "/pqr");
  const laMia = todasPqr.cuerpo?.pqr?.find((p) => p.radicado === miPqr.cuerpo?.radicado);
  revisar("PQR · el Admin VendeMás la ve con el nombre del negocio y un enlace temporal a la captura", laMia?.negocio_nombre === nombreNegocio && /^https:\/\/.+X-Amz-Signature=/.test(laMia?.captura_url ?? ""), `(${JSON.stringify(laMia).slice(0, 200)})`);
  const sinRespuesta = await pedir(plataforma, "POST", `/pqr/${miPqr.cuerpo?.radicado}/estado`, { estado: "resuelta", respuesta: "" });
  revisar("PQR · no se puede marcar resuelta sin respuesta (400)", sinRespuesta.codigo === 400, `(llegó ${sinRespuesta.codigo})`);
  await pedir(plataforma, "POST", `/pqr/${miPqr.cuerpo?.radicado}/estado`, { estado: "resuelta", respuesta: "Ya lo corregimos. Gracias por avisar." });
  const miasDespues = await pedir(admin, "GET", "/pqr/mias");
  revisar("PQR · el dueño ve la respuesta y el estado 'resuelta'", miasDespues.cuerpo?.pqr?.find((p) => p.radicado === miPqr.cuerpo?.radicado)?.respuesta === "Ya lo corregimos. Gracias por avisar.");
  extras.pqrDePrueba = miPqr.cuerpo?.radicado;

  revisar("Plataforma · el negocio aprobado aparece en la lista", negocios.cuerpo?.negocios?.some((n) => n.negocio_id === extras.negocioAprobado && n.nombre === "Negocio aprobado de prueba"));
  // ---------- 4b. Registro propio con entrada inmediata ----------
  // Simula a alguien que creó su cuenta (SignUp) y ya escribió el código: correo verificado,
  // SIN grupo y SIN negocio. Al registrar su negocio debe entrar de una vez como dueño.
  extras.registro = { correo: `prueba-registro-${azar(6)}@sinpromst.example`, clave: `Pr!${azar(10)}A9` };
  const creadoReg = await cognito.send(new AdminCreateUserCommand({
    UserPoolId: salidas.auth.user_pool_id, Username: extras.registro.correo, MessageAction: "SUPPRESS",
    UserAttributes: [{ Name: "email", Value: extras.registro.correo }, { Name: "email_verified", Value: "true" }],
  }));
  extras.registro.sub = creadoReg.User.Attributes.find((a) => a.Name === "sub").Value;
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId: salidas.auth.user_pool_id, Username: extras.registro.correo, Password: extras.registro.clave, Permanent: true }));
  const sesionReg = await cognito.send(new InitiateAuthCommand({
    AuthFlow: "USER_PASSWORD_AUTH", ClientId: salidas.auth.user_pool_client_id, AuthParameters: { USERNAME: extras.registro.correo, PASSWORD: extras.registro.clave },
  }));
  const datosRegistro = { nombre: "Dueña registrada", negocio: "Negocio registrado solo", tipo: "tienda", sedes: 1, celular: "3001234567", ciudad: "Pereira", direccion: "Calle 1 # 2-3", acepta_terminos: true };
  const registro = await pedir(sesionReg.AuthenticationResult.IdToken, "POST", "/negocio/registrar", datosRegistro);
  extras.registro.negocioId = registro.cuerpo?.negocio_id;
  revisar("Registro · cumple los requisitos y su negocio se crea AL INSTANTE (estado aprobado)", registro.codigo === 201 && registro.cuerpo?.estado === "aprobado" && /^n-/.test(extras.registro.negocioId ?? ""), `(llegó ${registro.codigo}: ${JSON.stringify(registro.cuerpo)})`);
  // Al renovar la sesión, el token trae el rol de dueño y entra a SU negocio
  const renovada = await cognito.send(new InitiateAuthCommand({ AuthFlow: "REFRESH_TOKEN_AUTH", ClientId: salidas.auth.user_pool_client_id, AuthParameters: { REFRESH_TOKEN: sesionReg.AuthenticationResult.RefreshToken } }));
  const duenoReg = renovada.AuthenticationResult.IdToken;
  const yoReg = await pedir(duenoReg, "GET", "/yo");
  revisar("Registro · al renovar la sesión entra como dueño de su negocio, con los términos aceptados", yoReg.cuerpo?.rol === "administrador" && yoReg.cuerpo?.negocio_id === extras.registro.negocioId && yoReg.cuerpo?.terminos?.aceptada === true, `(${JSON.stringify(yoReg.cuerpo)})`);
  const registroOtraVez = await pedir(duenoReg, "POST", "/negocio/registrar", datosRegistro);
  revisar("Registro · una cuenta que ya tiene negocio no puede crear otro (409)", registroOtraVez.codigo === 409, `(llegó ${registroOtraVez.codigo})`);

  // ---------- 4c. Consola del Admin VendeMás ----------
  const resumenColab = await pedir(colab, "GET", "/plataforma/resumen");
  revisar("Admin · el empleado NO ve el Panel de control (403)", resumenColab.codigo === 403, `(llegó ${resumenColab.codigo})`);
  const panel = await pedir(plataforma, "GET", "/plataforma/resumen");
  revisar("Admin · el Panel trae negocios, solicitudes y el estado de las alarmas de CloudWatch", panel.codigo === 200 && typeof panel.cuerpo?.negocios?.activos === "number" && panel.cuerpo?.alarmas?.total >= 1, `(llegó ${panel.codigo}: ${JSON.stringify(panel.cuerpo).slice(0, 220)})`);
  console.log(`   (gasto del mes leído de AWS Budgets: ${panel.cuerpo?.gasto ? `US$ ${panel.cuerpo.gasto.real} de ${panel.cuerpo.gasto.limite}` : "no disponible"})`);
  const negociosPanel = await pedir(plataforma, "GET", "/plataforma/negocios");
  const elRegistrado = negociosPanel.cuerpo?.negocios?.find((n) => n.negocio_id === extras.registro.negocioId);
  revisar("Admin · ve el negocio registrado como 'automático', con su ciudad y 1 persona", elRegistrado?.origen === "automatico" && elRegistrado?.ciudad === "Pereira" && elRegistrado?.personas === 1, `(${JSON.stringify(elRegistrado)})`);
  const suspendido = await pedir(plataforma, "POST", `/plataforma/negocios/${extras.registro.negocioId}/estado`, { estado: "suspendido" });
  const bloqueado = await pedir(duenoReg, "GET", "/productos");
  const yoSuspendido = await pedir(duenoReg, "GET", "/yo");
  revisar("Admin · suspender bloquea al negocio de inmediato (403) y la pantalla sabe que está suspendido", suspendido.codigo === 200 && bloqueado.codigo === 403 && yoSuspendido.cuerpo?.negocio_suspendido === true, `(suspender ${suspendido.codigo}, productos ${bloqueado.codigo}, yo ${JSON.stringify(yoSuspendido.cuerpo)})`);
  await pedir(plataforma, "POST", `/plataforma/negocios/${extras.registro.negocioId}/estado`, { estado: "activo" });
  const desbloqueado = await pedir(duenoReg, "GET", "/productos");
  revisar("Admin · reactivar lo devuelve a la normalidad (200)", desbloqueado.codigo === 200, `(llegó ${desbloqueado.codigo})`);
  // ---------- 4d. Admin VendeMás del jurado (botón público del login) ----------
  // Es un Admin real, pero solo cambia datos de ejemplo y ve ocultos los contactos reales.
  // (Necesita "npm run usuarios-demo" y "npm run limpiar-demo", que siembra los datos de ejemplo)
  const OCULTO = "Oculto en la cuenta demo";
  const entradaJurado = await pedir("", "POST", "/demo/entrar", { rol: "plataforma" });
  const jurado = entradaJurado.cuerpo?.id_token;
  revisar("Jurado · el botón «Admin VendeMás» entra con su propia cuenta", entradaJurado.codigo === 200 && Boolean(jurado), `(llegó ${entradaJurado.codigo})`);
  if (jurado) {
    const yoJurado = await pedir(jurado, "GET", "/yo");
    revisar("Jurado · /yo lo reconoce como Admin VendeMás en modo demo", yoJurado.cuerpo?.rol === "plataforma" && yoJurado.cuerpo?.es_demo === true, `(${JSON.stringify(yoJurado.cuerpo)})`);
    const panelJurado = await pedir(jurado, "GET", "/plataforma/resumen");
    revisar("Jurado · el Panel de control trae datos (negocios de ejemplo incluidos)", panelJurado.codigo === 200 && panelJurado.cuerpo?.negocios?.activos >= 4 && panelJurado.cuerpo?.solicitudes_pendientes >= 3, `(llegó ${panelJurado.codigo}: ${JSON.stringify(panelJurado.cuerpo?.negocios)})`);
    const listaJurado = (await pedir(jurado, "GET", "/plataforma/negocios")).cuerpo?.negocios ?? [];
    const ejemplo = listaJurado.find((n) => n.negocio_id === "demo-n-esquina");
    const real = listaJurado.find((n) => n.negocio_id === extras.registro?.negocioId);
    revisar("Jurado · ve los negocios de ejemplo completos y el contacto de los reales oculto", ejemplo?.personas === 3 && real?.celular === OCULTO && real?.direccion === OCULTO, `(ejemplo ${JSON.stringify(ejemplo)}, real ${JSON.stringify(real)})`);
    const tocarReal = await pedir(jurado, "POST", `/plataforma/negocios/${extras.registro?.negocioId}/estado`, { estado: "suspendido" });
    revisar("Jurado · NO puede suspender un negocio real (403)", tocarReal.codigo === 403, `(llegó ${tocarReal.codigo})`);
    const suspEjemplo = await pedir(jurado, "POST", "/plataforma/negocios/demo-n-fruver/estado", { estado: "suspendido" });
    const reactEjemplo = await pedir(jurado, "POST", "/plataforma/negocios/demo-n-fruver/estado", { estado: "activo" });
    revisar("Jurado · sí suspende y reactiva un negocio de ejemplo", suspEjemplo.codigo === 200 && suspEjemplo.cuerpo?.estado === "suspendido" && reactEjemplo.cuerpo?.estado === "activo", `(${suspEjemplo.codigo}/${reactEjemplo.codigo})`);
    const solicitudesJurado = (await pedir(jurado, "GET", "/solicitudes")).cuerpo?.solicitudes ?? [];
    const solReal = solicitudesJurado.find((x) => x.demo !== true);
    revisar("Jurado · en Solicitudes los datos de personas reales llegan ocultos", !solReal || (solReal.correo === OCULTO && solReal.nombre === OCULTO), `(${JSON.stringify(solReal)?.slice(0, 160)})`);
    if (solReal) {
      const rechazarReal = await pedir(jurado, "POST", `/solicitudes/${solReal.id}/rechazar`);
      revisar("Jurado · NO puede rechazar una solicitud real (403)", rechazarReal.codigo === 403, `(llegó ${rechazarReal.codigo})`);
    }
    const aprobarEjemplo = await pedir(jurado, "POST", "/solicitudes/demo-s-2/aprobar");
    revisar("Jurado · aprueba una solicitud de ejemplo: crea un negocio de ejemplo sin cuentas ni correos", aprobarEjemplo.codigo === 201 && /^demo-n-/.test(aprobarEjemplo.cuerpo?.negocio_id ?? ""), `(llegó ${aprobarEjemplo.codigo}: ${JSON.stringify(aprobarEjemplo.cuerpo)})`);
    // Uso de la plataforma: solo conteos por empresa (sin montos ni nombres de personas)
    const uso = await pedir(jurado, "GET", "/plataforma/uso");
    const usoEjemplo = uso.cuerpo?.empresas?.find((e) => e.negocio_id === "demo-n-esquina");
    const sinPrivados = !JSON.stringify(uso.cuerpo ?? {}).match(/total_ventas|abierto_por|@/);
    revisar("Jurado · Uso de la plataforma: conteos por empresa (Caja, Asistente, Acciones, ADN) sin datos privados", uso.codigo === 200 && uso.cuerpo?.totales?.empresas >= 5 && usoEjemplo?.caja?.ventas_7d > 0 && sinPrivados, `(llegó ${uso.codigo}: ${JSON.stringify(uso.cuerpo?.totales)})`);
    const usoDueno = await pedir(admin, "GET", "/plataforma/uso");
    const usoEmpleado = await pedir(colab, "GET", "/plataforma/uso");
    revisar("Uso de la plataforma · el Dueño y el Empleado NO lo ven (403)", usoDueno.codigo === 403 && usoEmpleado.codigo === 403, `(dueño ${usoDueno.codigo}, empleado ${usoEmpleado.codigo})`);
    const pqrJurado = (await pedir(jurado, "GET", "/pqr")).cuerpo?.pqr ?? [];
    const pqrEjemplo = pqrJurado.find((p) => p.radicado === "PQR-DEMO-0001");
    const pqrReal = pqrJurado.find((p) => p.demo !== true);
    revisar("Jurado · ve las PQR de ejemplo y las reales sin su contenido", Boolean(pqrEjemplo?.descripcion?.length > 20) && (!pqrReal || pqrReal.descripcion === OCULTO), `(${pqrJurado.length} PQR)`);
    const atenderEjemplo = await pedir(jurado, "POST", "/pqr/PQR-DEMO-0002/estado", { estado: "en_revision" });
    revisar("Jurado · atiende una PQR de ejemplo (200)", atenderEjemplo.codigo === 200, `(llegó ${atenderEjemplo.codigo})`);
    if (pqrReal) {
      const atenderReal = await pedir(jurado, "POST", `/pqr/${pqrReal.radicado}/estado`, { estado: "en_revision" });
      revisar("Jurado · NO puede cambiar una PQR real (403)", atenderReal.codigo === 403, `(llegó ${atenderReal.codigo})`);
    }
  }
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
  if (extras.registro?.sub) {
    // El negocio que se registró solo: su usuario, su fila, su negocio y su solicitud
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: salidas.auth.user_pool_id, Username: extras.registro.correo })).catch(() => {});
    await dynamo.send(new DeleteCommand({ TableName: tablaMiembros, Key: { sub: extras.registro.sub } })).catch(() => {});
    if (extras.registro.negocioId) await dynamo.send(new DeleteCommand({ TableName: tablaNegocios, Key: { negocio_id: extras.registro.negocioId } })).catch(() => {});
    const tablaSol = await buscarTabla("TablaSolicitudes");
    const suyas = await dynamo.send(new ScanCommand({ TableName: tablaSol, FilterExpression: "correo = :c", ExpressionAttributeValues: { ":c": extras.registro.correo } }));
    for (const fila of suyas.Items ?? []) await dynamo.send(new DeleteCommand({ TableName: tablaSol, Key: { id: fila.id } })).catch(() => {});
  }
  if (extras.solicitudId) {
    await dynamo.send(new DeleteCommand({ TableName: await buscarTabla("TablaSolicitudes"), Key: { id: extras.solicitudId } })).catch(() => {});
  }
  console.log("\n(Se borraron el negocio y los usuarios de prueba)");
}

console.log(`\nResultado: ${pasaron} pasaron, ${fallaron} fallaron.`);
process.exit(fallaron === 0 ? 0 : 1);
