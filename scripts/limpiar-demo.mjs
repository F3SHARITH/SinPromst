// =====================================================================
// limpiar-demo.mjs · Deja la demo como nueva (antes de grabar el video)
// ---------------------------------------------------------------------
// Uso (desde la raíz del proyecto):   npm run limpiar-demo
// Qué borra:
//   1. Las marcas de "acción hecha" DE LA DEMO (claves "demo#..."). Las de los negocios reales no se tocan.
//   2. Las solicitudes de prueba (las que usan un correo @vendemas.example)
//   3. Las PQR de prueba (correos de dominios .example, reservados para pruebas)
//   4. Los negocios de ejemplo del Admin (demo: true)
// Y después SIEMBRA los datos de ejemplo de la consola del Admin VendeMás:
//   negocios, solicitudes por revisar e historial, y PQR (todos marcados demo).
// Qué NO toca: las ventas, la caché, los datos del negocio, los negocios reales
// ni el historial del asistente (ese se borra solo a los 7 días).
// =====================================================================

import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";

const cliente = new DynamoDBClient({ region: process.env.AWS_REGION ?? "us-east-2" });
const dynamo = DynamoDBDocumentClient.from(cliente);

// Busca la tabla por la parte fija de su nombre (Amplify le agrega letras al azar)
async function buscarTabla(parte) {
  const { TableNames = [] } = await cliente.send(new ListTablesCommand({}));
  const tabla = TableNames.find((nombre) => nombre.includes(parte));
  if (!tabla) throw new Error(`No encontré la tabla ${parte}. ¿Ya desplegaste?`);
  return tabla;
}

// 1. Marcas de "hecha"
const tablaHechas = await buscarTabla("TablaAccionesHechas");
const hechas = await dynamo.send(new ScanCommand({
  TableName: tablaHechas,
  FilterExpression: "begins_with(id, :demo)",
  ExpressionAttributeValues: { ":demo": "demo#" },
}));
for (const item of hechas.Items ?? []) {
  await dynamo.send(new DeleteCommand({ TableName: tablaHechas, Key: { id: item.id } }));
}
console.log(`Acciones hechas de la demo borradas: ${hechas.Items?.length ?? 0}`);

// 2. Solicitudes de prueba
const tablaSolicitudes = await buscarTabla("TablaSolicitudes");
const solicitudes = await dynamo.send(new ScanCommand({ TableName: tablaSolicitudes }));
const dePrueba = (solicitudes.Items ?? []).filter((s) => String(s.correo).endsWith("@vendemas.example"));
for (const item of dePrueba) {
  await dynamo.send(new DeleteCommand({ TableName: tablaSolicitudes, Key: { id: item.id } }));
}
console.log(`Solicitudes de prueba borradas: ${dePrueba.length}`);

// 3. PQR de prueba (y su captura en S3 se queda: es diminuta y no es pública)
const tablaPqr = await buscarTabla("TablaPqr");
const pqr = await dynamo.send(new ScanCommand({ TableName: tablaPqr }));
const pqrDePrueba = (pqr.Items ?? []).filter((p) => String(p.correo).endsWith(".example"));
for (const item of pqrDePrueba) {
  await dynamo.send(new DeleteCommand({ TableName: tablaPqr, Key: { radicado: item.radicado } }));
}
console.log(`PQR de prueba borradas: ${pqrDePrueba.length}`);
// 4. Negocios de ejemplo (los reales no tienen "demo: true" y no se tocan)
const tablaNegocios = await buscarTabla("TablaNegocios");
const negociosDemo = await dynamo.send(new ScanCommand({ TableName: tablaNegocios, FilterExpression: "demo = :si", ExpressionAttributeValues: { ":si": true } }));
for (const item of negociosDemo.Items ?? []) {
  await dynamo.send(new DeleteCommand({ TableName: tablaNegocios, Key: { negocio_id: item.negocio_id } }));
}
console.log(`Negocios de ejemplo borrados: ${negociosDemo.Items?.length ?? 0}`);

// ---------- 5. Datos de ejemplo de la consola del Admin VendeMás ----------
// Inventados y marcados "demo": el jurado ve la consola con vida, y la cuenta demo
// del Admin solo puede cambiar estos (la API protege los reales).
const haceDias = (dias, hora = 10) => { const f = new Date(); f.setDate(f.getDate() - dias); f.setHours(hora, 15, 0, 0); return f.toISOString(); };
const NEGOCIOS_EJEMPLO = [
  { negocio_id: "demo-n-carmen", nombre: "Tienda Doña Carmen (demo)", tipo: "tienda", sedes: 1, ciudad: "Pereira", estado: "activo", origen: "automatico", personas_demo: 2, creadoEn: haceDias(40) },
  { negocio_id: "demo-n-esquina", nombre: "Minimercado La Esquina (demo)", tipo: "minimercado", sedes: 1, ciudad: "Medellín", estado: "activo", origen: "automatico", personas_demo: 3, creadoEn: haceDias(2, 9) },
  { negocio_id: "demo-n-surtimax", nombre: "Surtidora El Ahorro (demo)", tipo: "cadena", sedes: 4, ciudad: "Bogotá", estado: "activo", origen: "manual", personas_demo: 9, creadoEn: haceDias(5, 16) },
  { negocio_id: "demo-n-fruver", nombre: "Fruver Don Jorge (demo)", tipo: "tienda", sedes: 1, ciudad: "Cali", estado: "activo", origen: "automatico", personas_demo: 1, creadoEn: haceDias(1, 18) },
  { negocio_id: "demo-n-granero", nombre: "Granero San José (demo)", tipo: "tienda", sedes: 2, ciudad: "Manizales", estado: "suspendido", origen: "manual", personas_demo: 2, creadoEn: haceDias(25) },
];
// Uso inventado de cada empresa de ejemplo (módulo "Uso de la plataforma" del Admin): solo conteos
const usoEjemplo = (turnos, ventas, personas, abierta, acciones, telegram, preguntas, solas, pedidos, adnDias) => ({
  caja: { turnos_7d: turnos, ventas_7d: ventas, personas, abierta, ultima: turnos ? haceDias(abierta ? 0 : 1, 8) : null },
  acciones_48h: acciones,
  asistente: { telegram, preguntas_7d: preguntas, respondidas_solo_7d: solas, pedidos_7d: pedidos },
  adn_calculado_en: adnDias === null ? null : haceDias(adnDias, 6),
});
const USO_EJEMPLO = {
  "demo-n-carmen": usoEjemplo(7, 184, 2, true, 3, true, 46, 31, 9, 0),
  "demo-n-esquina": usoEjemplo(5, 122, 3, true, 2, true, 28, 22, 6, 0),
  "demo-n-surtimax": usoEjemplo(26, 910, 9, true, 5, false, 0, 0, 0, 1),
  "demo-n-fruver": usoEjemplo(1, 14, 1, false, 0, false, 3, 2, 0, null),
  "demo-n-granero": usoEjemplo(0, 0, 2, false, 0, false, 0, 0, 0, 20),
};
for (const n of NEGOCIOS_EJEMPLO) {
  await dynamo.send(new PutCommand({ TableName: tablaNegocios, Item: { ...n, demo: true, uso_demo: USO_EJEMPLO[n.negocio_id], celular: "300 000 0000", direccion: "Dirección de ejemplo", aprobadoPor: n.origen === "automatico" ? "automatico" : "admin" } }));
}

const SOLICITUDES_EJEMPLO = [
  // Por revisar: no cumplieron un requisito, por eso no entraron solas
  { id: "demo-s-1", nombre: "Marta Ríos", negocio: "Panadería Trigo Dorado (demo)", tipo: "tienda", sedes: 1, ciudad: "Armenia", celular: "", direccion: "Calle 12 # 8-30", mensaje: "Quiero saber qué pan se me queda sin vender.", estado: "pendiente", motivo_revision: "Falta el celular de contacto", recibidaEn: haceDias(0, 8) },
  { id: "demo-s-2", nombre: "Luis Peña", negocio: "Droguería Vida (demo)", tipo: "otro", sedes: 2, ciudad: "", direccion: "", celular: "3001112233", mensaje: "Tenemos dos sedes y vendemos por WhatsApp.", estado: "pendiente", motivo_revision: "Falta la ciudad y la dirección", recibidaEn: haceDias(1, 15) },
  { id: "demo-s-3", nombre: "Ana Gómez", negocio: "Cadena Mercamás (demo)", tipo: "cadena", sedes: 12, ciudad: "Barranquilla", direccion: "Cra 45 # 70-10", celular: "3014445566", mensaje: "Somos una cadena: queremos revisión del equipo antes de entrar.", estado: "pendiente", motivo_revision: "Cadena con más de 10 sedes: la revisa el equipo", recibidaEn: haceDias(0, 11) },
  // Historial
  { id: "demo-s-4", nombre: "Jorge Díaz", negocio: "Fruver Don Jorge (demo)", tipo: "tienda", sedes: 1, ciudad: "Cali", direccion: "Calle 5 # 3-20", celular: "3025556677", mensaje: "", estado: "aprobada", aprobada_por: "automatico", negocio_id: "demo-n-fruver", recibidaEn: haceDias(1, 18), revisadaEn: haceDias(1, 18) },
  { id: "demo-s-5", nombre: "Rosa Mejía", negocio: "Surtidora El Ahorro (demo)", tipo: "cadena", sedes: 4, ciudad: "Bogotá", direccion: "Av 68 # 20-15", celular: "3108889900", mensaje: "", estado: "aprobada", aprobada_por: "admin", negocio_id: "demo-n-surtimax", recibidaEn: haceDias(6, 10), revisadaEn: haceDias(5, 16) },
  { id: "demo-s-6", nombre: "Prueba Falsa", negocio: "asdasd (demo)", tipo: "otro", sedes: 1, ciudad: "", direccion: "", celular: "", mensaje: "", estado: "rechazada", motivo_revision: "Datos incompletos", recibidaEn: haceDias(3, 22), revisadaEn: haceDias(3, 23) },
];
for (const sol of SOLICITUDES_EJEMPLO) {
  const correo = `${sol.id}@vendemas.example`; // dominio de pruebas: nunca se le envía nada
  await dynamo.send(new PutCommand({ TableName: tablaSolicitudes, Item: { ...sol, correo, demo: true } }));
}

const PQR_EJEMPLO = [
  { radicado: "PQR-DEMO-0001", tipo: "falla", modulo: "caja", descripcion: "Al cerrar la caja el sobrante me salió en rojo aunque cuadraba. ¿Es un error?", estado: "recibida", origen: "app", nombre: "", negocio_nombre: "Minimercado La Esquina (demo)", creada: haceDias(0, 9) },
  { radicado: "PQR-DEMO-0002", tipo: "peticion", modulo: "asistente", descripcion: "¿Pueden agregar que el asistente responda los domingos con otro horario?", estado: "en_revision", origen: "app", nombre: "", negocio_nombre: "Surtidora El Ahorro (demo)", creada: haceDias(2, 14) },
  { radicado: "PQR-DEMO-0003", tipo: "queja", modulo: "pagina_publica", descripcion: "Me registré pero el código del correo me llegó a spam. Revisen por favor.", estado: "recibida", origen: "publica", nombre: "Visitante de ejemplo", negocio_nombre: "", creada: haceDias(1, 20) },
  { radicado: "PQR-DEMO-0004", tipo: "sugerencia", modulo: "inventario", descripcion: "Sería útil ver el inventario ordenado por lo que más se vende.", estado: "resuelta", origen: "app", nombre: "", negocio_nombre: "Tienda Doña Carmen (demo)", respuesta: "¡Gracias! Lo dejamos en la lista de mejoras del próximo mes.", creada: haceDias(9, 11) },
];
const enDias = (fecha, dias) => { const f = new Date(fecha); f.setDate(f.getDate() + dias); return f.toISOString().slice(0, 10); };
for (const p of PQR_EJEMPLO) {
  await dynamo.send(new PutCommand({ TableName: tablaPqr, Item: {
    ...p, demo: true, correo: `${p.radicado.toLowerCase()}@vendemas.example`, autor_sub: "demo", negocio_id: "",
    fecha_limite: enDias(p.creada, 21), respuesta: p.respuesta ?? "",
  } }));
}
console.log(`Datos de ejemplo del Admin: ${NEGOCIOS_EJEMPLO.length} negocios, ${SOLICITUDES_EJEMPLO.length} solicitudes y ${PQR_EJEMPLO.length} PQR.`);
console.log("Listo: la demo quedó como nueva.");
