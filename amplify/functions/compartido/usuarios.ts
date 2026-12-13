// =====================================================================
// usuarios.ts · Crear y retirar usuarios en Cognito
// ---------------------------------------------------------------------
// Lo usan:
//   - solicitudes: el equipo VendeMás aprueba un negocio y crea a su dueño
//   - equipo:      el dueño invita o retira a sus colaboradores
// La CONTRASEÑA nunca pasa por aquí: Cognito le envía al correo una clave
// temporal y la persona pone la suya al primer ingreso.
// =====================================================================

import {
  CognitoIdentityProviderClient, AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminDisableUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const cognito = new CognitoIdentityProviderClient({});
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class UsuarioYaExiste extends Error {}

// Crea el usuario, lo mete al grupo de su rol y lo une a su negocio en TablaMiembros. Devuelve su "sub".
export async function crearMiembro(datos: { correo: string; nombre: string; rol: "administrador" | "colaborador"; negocioId: string; invitadoPor: string }) {
  const grupo = datos.rol === "administrador" ? "administradores" : "colaboradores";

  // 1. Usuario en Cognito (le llega un correo con la clave temporal)
  let sub = "";
  try {
    const creado = await cognito.send(new AdminCreateUserCommand({
      UserPoolId: process.env.USER_POOL_ID,
      Username: datos.correo,
      UserAttributes: [
        { Name: "email", Value: datos.correo },
        { Name: "email_verified", Value: "true" },
        { Name: "name", Value: datos.nombre },
      ],
      DesiredDeliveryMediums: ["EMAIL"],
    }));
    sub = creado.User?.Attributes?.find((a) => a.Name === "sub")?.Value ?? "";
  } catch (error) {
    if ((error as Error).name === "UsernameExistsException") throw new UsuarioYaExiste("Ya existe un usuario con ese correo");
    throw error;
  }

  // 2. Grupo = rol
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: process.env.USER_POOL_ID, Username: datos.correo, GroupName: grupo }));

  // 3. Fila en TablaMiembros: así el servidor sabe a qué negocio pertenece
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_MIEMBROS,
    Item: {
      sub, negocio_id: datos.negocioId, rol: datos.rol, correo: datos.correo, nombre: datos.nombre,
      estado: "activo", creadoEn: new Date().toISOString(), invitadoPor: datos.invitadoPor,
    },
  }));
  return sub;
}

// Retira a una persona: se deshabilita en Cognito (ya no puede entrar) y se marca en la tabla
export async function retirarMiembro(sub: string, correo: string) {
  await cognito.send(new AdminDisableUserCommand({ UserPoolId: process.env.USER_POOL_ID, Username: correo }));
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_MIEMBROS,
    Key: { sub },
    UpdateExpression: "SET estado = :estado, retiradoEn = :fecha",
    ExpressionAttributeValues: { ":estado": "retirado", ":fecha": new Date().toISOString() },
  }));
}
