// =====================================================================
// crear-negocio-prueba.mjs · Crea un negocio REAL vacío y sus usuarios
// ---------------------------------------------------------------------
// Para probar VendeMás con datos reales (no la tienda de demo).
// Uso (desde la raíz, después de desplegar):
//   npm run negocio-prueba -- --nombre "Mi Tienda" --admin correo1 --colaborador correo2 --plataforma correo3
// Qué hace:
//   1. crea el negocio en TablaNegocios (empieza VACÍO: sin productos, clientes ni ventas)
//   2. crea cada usuario en Cognito: AWS le envía al correo una CLAVE TEMPORAL
//      (este script nunca ve ni escribe contraseñas)
//   3. mete a cada uno en su grupo (rol) y lo une al negocio en TablaMiembros
// Los correos llegan por argumento y NO se guardan en ningún archivo del repositorio.
// Si un usuario ya existe, no se vuelve a crear: solo se revisa su grupo y su negocio.
// =====================================================================

import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  CognitoIdentityProviderClient, AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminGetUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

// 0. Leer los argumentos --nombre, --admin, --colaborador, --plataforma
const argumentos = Object.fromEntries(process.argv.slice(2).join(" ").split(/\s*--/).filter(Boolean).map((parte) => {
  const [clave, ...resto] = parte.trim().split(/\s+/);
  return [clave, resto.join(" ").replace(/^"|"$/g, "")];
}));
const { nombre, admin, colaborador, plataforma } = argumentos;
if (!nombre || !admin) {
  console.error('Uso: npm run negocio-prueba -- --nombre "Mi Tienda" --admin correo --colaborador correo --plataforma correo');
  process.exit(1);
}

const salidas = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const userPoolId = salidas.auth?.user_pool_id;
const region = salidas.auth?.aws_region ?? "us-east-2";
const cognito = new CognitoIdentityProviderClient({ region });
const dynamoBase = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(dynamoBase);

// Los nombres reales de las tablas los pone Amplify (llevan sufijos): se buscan por su nombre corto.
// Si hay varios ambientes (sandbox y producción), --entorno "texto" elige el que contenga ese texto.
async function buscarTabla(nombreCorto) {
  const todas = [];
  let token;
  do {
    const lista = await dynamoBase.send(new ListTablesCommand({ ExclusiveStartTableName: token }));
    todas.push(...(lista.TableNames ?? []));
    token = lista.LastEvaluatedTableName;
  } while (token);
  const candidatas = todas.filter((t) => t.includes(nombreCorto) && (!argumentos.entorno || t.includes(argumentos.entorno)));
  if (candidatas.length === 1) return candidatas[0];
  if (!candidatas.length) throw new Error(`No encontré la tabla ${nombreCorto}. ¿Ya desplegaste?`);
  throw new Error(`Hay ${candidatas.length} tablas ${nombreCorto}. Agrega --entorno con parte del nombre del ambiente (por ejemplo sandbox o main).`);
}

// Crea (o reutiliza) un usuario en Cognito y devuelve su "sub"
async function usuario(correo, nombreVisible, grupo) {
  let sub;
  try {
    const existente = await cognito.send(new AdminGetUserCommand({ UserPoolId: userPoolId, Username: correo }));
    sub = existente.UserAttributes.find((a) => a.Name === "sub").Value;
    console.log(`  · ${grupo}: ya existía (no se cambió su contraseña)`);
  } catch (error) {
    if (error.name !== "UserNotFoundException") throw error;
    const creado = await cognito.send(new AdminCreateUserCommand({
      UserPoolId: userPoolId,
      Username: correo,
      UserAttributes: [
        { Name: "email", Value: correo },
        { Name: "email_verified", Value: "true" },
        { Name: "name", Value: nombreVisible },
      ],
      DesiredDeliveryMediums: ["EMAIL"], // AWS le manda la clave temporal al correo
    }));
    sub = creado.User.Attributes.find((a) => a.Name === "sub").Value;
    console.log(`  ✔ ${grupo}: creado (le llegará un correo con su clave temporal)`);
  }
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: userPoolId, Username: correo, GroupName: grupo }));
  return sub;
}

const tablaNegocios = await buscarTabla("TablaNegocios");
const tablaMiembros = await buscarTabla("TablaMiembros");

// 1. El negocio (vacío)
const letras = "abcdefghijklmnopqrstuvwxyz0123456789";
const negocioId = `n-${[...randomBytes(8)].map((b) => letras[b % letras.length]).join("")}`;
const ahora = new Date().toISOString();
await dynamo.send(new PutCommand({
  TableName: tablaNegocios,
  Item: { negocio_id: negocioId, nombre, tipo: "tienda", sedes: 1, estado: "activo", creadoEn: ahora, aprobadoPor: "script" },
}));
console.log(`Negocio "${nombre}" creado (${negocioId}). Empieza vacío.`);

// 2 y 3. Usuarios, grupos y membresía
const miembros = [
  { correo: admin, rol: "administrador", grupo: "administradores", nombreVisible: `Administrador de ${nombre}` },
  colaborador && { correo: colaborador, rol: "colaborador", grupo: "colaboradores", nombreVisible: `Colaborador de ${nombre}` },
].filter(Boolean);
for (const m of miembros) {
  const sub = await usuario(m.correo, m.nombreVisible, m.grupo);
  await dynamo.send(new PutCommand({
    TableName: tablaMiembros,
    Item: { sub, negocio_id: negocioId, rol: m.rol, correo: m.correo, nombre: m.nombreVisible, estado: "activo", creadoEn: ahora, invitadoPor: "script" },
  }));
}
if (plataforma) {
  const sub = await usuario(plataforma, "Equipo VendeMás", "plataforma");
  // El equipo VendeMás no pertenece a ningún negocio: su fila solo guarda la aceptación de términos
  await dynamo.send(new PutCommand({ TableName: tablaMiembros, Item: { sub, rol: "plataforma", correo: plataforma, nombre: "Equipo VendeMás", estado: "activo", creadoEn: ahora } }));
}
console.log("\nListo. Cada persona entra en /entrar con la clave temporal del correo y crea su contraseña.");
