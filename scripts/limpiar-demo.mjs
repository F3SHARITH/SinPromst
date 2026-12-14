// =====================================================================
// limpiar-demo.mjs · Deja la demo como nueva (antes de grabar el video)
// ---------------------------------------------------------------------
// Uso (desde la raíz del proyecto):   npm run limpiar-demo
// Qué borra:
//   1. Las marcas de "acción hecha" DE LA DEMO (claves "demo#..."). Las de los negocios reales no se tocan.
//   2. Las solicitudes de prueba (las que usan un correo @vendemas.example)
//   3. Las PQR de prueba (correos de dominios .example, reservados para pruebas)
// Qué NO toca: las ventas, la caché, los datos del negocio ni el historial
// del asistente (ese se borra solo a los 7 días).
// =====================================================================

import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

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
console.log("Listo: la demo quedó como nueva.");
