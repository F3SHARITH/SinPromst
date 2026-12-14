// =====================================================================
// crear-usuarios-demo.mjs · Crea las 2 cuentas de demo en Cognito
// ---------------------------------------------------------------------
// Uso (después de desplegar, desde la raíz del proyecto):
//   npm run usuarios-demo
// Qué hace, para cada cuenta (administrador y colaborador):
//   1. inventa una contraseña fuerte al azar
//   2. crea el usuario en Cognito (o lo reutiliza si ya existe)
//   3. le pone esa contraseña y lo mete en su grupo
//   4. guarda la contraseña CIFRADA en SSM Parameter Store
// La contraseña nunca se muestra ni se escribe en archivos: solo la lee
// la Lambda demo-entrar. Correrlo otra vez cambia las contraseñas.
// =====================================================================

import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  CognitoIdentityProviderClient, AdminCreateUserCommand, AdminSetUserPasswordCommand, AdminAddUserToGroupCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { SSMClient, PutParameterCommand } from "@aws-sdk/client-ssm";

const CUENTAS = [
  { correo: "demo-admin@vendemas.example", grupo: "administradores", parametro: "/vendemas/demo/administrador" },
  { correo: "demo-colaborador@vendemas.example", grupo: "colaboradores", parametro: "/vendemas/demo/colaborador" },
];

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

// Contraseña al azar que cumple la política de Cognito (mayúscula, minúscula, número y símbolo)
function inventarClave() {
  return `Vm-${randomBytes(18).toString("base64url")}a7!`;
}

for (const cuenta of CUENTAS) {
  // 2. Crear el usuario (sin mandarle correo: es una cuenta de demo)
  try {
    await cognito.send(new AdminCreateUserCommand({
      UserPoolId: userPoolId,
      Username: cuenta.correo,
      MessageAction: "SUPPRESS",
      UserAttributes: [
        { Name: "email", Value: cuenta.correo },
        { Name: "email_verified", Value: "true" },
      ],
    }));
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

  console.log(`Listo: ${cuenta.correo} en el grupo ${cuenta.grupo} (contraseña guardada en ${cuenta.parametro})`);
}
