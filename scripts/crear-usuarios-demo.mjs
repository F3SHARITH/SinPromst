// =====================================================================
// crear-usuarios-demo.mjs · Crea las 3 cuentas de demo en Cognito (una por rol)
// ---------------------------------------------------------------------
// Uso (después de desplegar, desde la raíz del proyecto):
//   npm run usuarios-demo
// Qué hace, para cada cuenta (Dueño, Empleado y Admin VendeMás):
//   1. inventa una contraseña fuerte al azar
//   2. crea el usuario en Cognito (o lo reutiliza si ya existe)
//   3. le pone esa contraseña y lo mete en su grupo
//   4. guarda la contraseña CIFRADA en SSM Parameter Store
//   5. escribe correos y contraseñas en ACCESOS-JURADO.local.md, para pegarlos
//      en el formulario de entrega. Ese archivo está en .gitignore: NUNCA se sube
//      (el repositorio es público).
// La Lambda demo-entrar lee las contraseñas de SSM (botones del login).
// Correrlo otra vez cambia las contraseñas (y reescribe el archivo local).
// =====================================================================

import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  CognitoIdentityProviderClient, AdminCreateUserCommand, AdminSetUserPasswordCommand, AdminAddUserToGroupCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { SSMClient, PutParameterCommand } from "@aws-sdk/client-ssm";
import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

const CUENTAS = [
  { correo: "demo-admin@vendemas.example", grupo: "administradores", parametro: "/vendemas/demo/administrador" },
  { correo: "demo-colaborador@vendemas.example", grupo: "colaboradores", parametro: "/vendemas/demo/colaborador" },
  // Admin VendeMás del jurado: consola completa, pero la API solo le deja cambiar datos de ejemplo
  { correo: "demo-vendemas@vendemas.example", grupo: "plataforma", parametro: "/vendemas/demo/plataforma", rol: "plataforma" },
];
const NOMBRES_ROL = { administradores: "Dueño del negocio", colaboradores: "Empleado", plataforma: "Admin VendeMás" };

// 1. Leer el user pool de amplify_outputs.json (lo crea "npx ampx sandbox")
const salidas = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const userPoolId = salidas.auth?.user_pool_id;
const region = salidas.auth?.aws_region ?? "us-east-2";
if (!userPoolId) {
  console.error("No encontré auth.user_pool_id en amplify_outputs.json. Despliega primero.");
  process.exit(1);
}

const cognito = new CognitoIdentityProviderClient({ region });
const ssm = new SSMClient({ region });
const dynamoBase = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(dynamoBase);
const accesos = []; // correo y contraseña de cada rol, para el archivo local

// Contraseña al azar que cumple la política de Cognito (mayúscula, minúscula, número y símbolo)
function inventarClave() {
  return `Vm-${randomBytes(18).toString("base64url")}a7!`;
}

for (const cuenta of CUENTAS) {
  // 2. Crear el usuario (sin mandarle correo: es una cuenta de demo)
  let sub = "";
  try {
    const creado = await cognito.send(new AdminCreateUserCommand({
      UserPoolId: userPoolId,
      Username: cuenta.correo,
      MessageAction: "SUPPRESS",
      UserAttributes: [
        { Name: "email", Value: cuenta.correo },
        { Name: "email_verified", Value: "true" },
      ],
    }));
    sub = creado.User?.Attributes?.find((a) => a.Name === "sub")?.Value ?? "";
  } catch (error) {
    if (error.name !== "UsernameExistsException") throw error; // si ya existe, se reutiliza
  }

  // 3. Contraseña definitiva y grupo
  const clave = inventarClave();
  await cognito.send(new AdminSetUserPasswordCommand({
    UserPoolId: userPoolId, Username: cuenta.correo, Password: clave, Permanent: true,
  }));
  await cognito.send(new AdminAddUserToGroupCommand({
    UserPoolId: userPoolId, Username: cuenta.correo, GroupName: cuenta.grupo,
  }));

  // 4. Guardar la contraseña cifrada (SecureString) para la Lambda demo-entrar
  await ssm.send(new PutParameterCommand({
    Name: cuenta.parametro, Value: clave, Type: "SecureString", Overwrite: true,
    Description: "Contraseña de la cuenta demo de VendeMás (la usa la Lambda demo-entrar)",
  }));

  // 5. El Admin VendeMás queda registrado en TablaMiembros (sin negocio, como el equipo)
  if (cuenta.rol === "plataforma" && sub) {
    const { TableNames = [] } = await dynamoBase.send(new ListTablesCommand({}));
    const tablaMiembros = TableNames.find((n) => n.includes("TablaMiembros"));
    await dynamo.send(new PutCommand({ TableName: tablaMiembros, Item: { sub, rol: "plataforma", correo: cuenta.correo, estado: "activo" } }));
  }

  accesos.push({ rol: NOMBRES_ROL[cuenta.grupo], correo: cuenta.correo, clave });
  console.log(`Listo: ${cuenta.correo} en el grupo ${cuenta.grupo} (contraseña guardada en ${cuenta.parametro})`);
}

// 6. Archivo LOCAL para el formulario de entrega (en .gitignore: no se sube)
writeFileSync("ACCESOS-JURADO.local.md", [
  "# Accesos del jurado · VendeMás (NO SUBIR: este archivo está en .gitignore)",
  "",
  "Página: https://main.d2i5vkwjn22ek7.amplifyapp.com/entrar  (o el botón «Ver demo (jurado)», sin escribir nada)",
  "",
  "| Rol | Correo | Contraseña |",
  "|---|---|---|",
  ...accesos.map((a) => `| ${a.rol} | ${a.correo} | ${a.clave} |`),
  "",
  "La cuenta Admin VendeMás ve toda la consola; por seguridad solo puede cambiar los datos de ejemplo (marcados «demo»).",
  "",
].join("\n"));
console.log("Correos y contraseñas en ACCESOS-JURADO.local.md (no se sube a git).");
