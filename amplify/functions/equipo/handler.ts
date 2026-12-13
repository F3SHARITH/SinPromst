// =====================================================================
// equipo · GET /equipo   (solo administradores)
// ---------------------------------------------------------------------
// Lista las personas que tienen acceso al negocio y su rol, leyéndolas
// de los dos grupos de Cognito. Un colaborador recibe 403.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { CognitoIdentityProviderClient, ListUsersInGroupCommand } from "@aws-sdk/client-cognito-identity-provider";
import { responder, responderError, registrar } from "../compartido/respuestas";
import { esAdministrador, GRUPO_ADMIN, GRUPO_COLABORADOR } from "../compartido/roles";

const cognito = new CognitoIdentityProviderClient({});

// Trae los usuarios de un grupo y los deja con forma simple
async function usuariosDelGrupo(grupo: string, rol: string) {
  const respuesta = await cognito.send(new ListUsersInGroupCommand({
    UserPoolId: process.env.USER_POOL_ID,
    GroupName: grupo,
    Limit: 50,
  }));
  return (respuesta.Users ?? []).map((usuario) => ({
    correo: usuario.Attributes?.find((atributo) => atributo.Name === "email")?.Value ?? "",
    rol,
    activo: usuario.Enabled ?? false,
  }));
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  // 1. Solo el administrador puede ver el equipo
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");

  try {
    // 2. Leer los dos grupos al mismo tiempo
    const [administradores, colaboradores] = await Promise.all([
      usuariosDelGrupo(GRUPO_ADMIN, "administrador"),
      usuariosDelGrupo(GRUPO_COLABORADOR, "colaborador"),
    ]);
    const personas = [...administradores, ...colaboradores];
    registrar("info", "equipo_consultado", { cantidad: personas.length });
    return responder(200, { personas });
  } catch (error) {
    registrar("error", "equipo_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos traer tu equipo. Intenta de nuevo.");
  }
};
