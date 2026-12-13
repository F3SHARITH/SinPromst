// =====================================================================
// roles.ts · Saber qué rol tiene quien hace la petición
// ---------------------------------------------------------------------
// API Gateway ya revisó que el token de Cognito es válido. Aquí solo
// leemos de ese token los grupos del usuario (claim "cognito:groups").
// Así cada Lambda decide si deja pasar o responde 403 (prohibido).
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";

export const GRUPO_ADMIN = "administradores";
export const GRUPO_COLABORADOR = "colaboradores";

// Devuelve la lista de grupos del usuario, por ejemplo ["administradores"].
// API Gateway a veces la entrega como texto "[administradores colaboradores]",
// por eso se limpian los corchetes y se separa por espacios o comas.
export function gruposDelUsuario(evento: APIGatewayProxyEventV2WithJWTAuthorizer): string[] {
  const valor = evento.requestContext?.authorizer?.jwt?.claims?.["cognito:groups"];
  if (!valor) return [];
  if (Array.isArray(valor)) return valor.map(String);
  return String(valor).replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
}

export function esAdministrador(evento: APIGatewayProxyEventV2WithJWTAuthorizer): boolean {
  return gruposDelUsuario(evento).includes(GRUPO_ADMIN);
}

// Correo del usuario (para registros y respuestas), si viene en el token
export function correoDelUsuario(evento: APIGatewayProxyEventV2WithJWTAuthorizer): string {
  return String(evento.requestContext?.authorizer?.jwt?.claims?.email ?? "");
}

// Las cuentas de los botones "Probar como…" (públicas). En ellas los cambios
// no tocan los datos que ven todos los visitantes ("modo demo").
export function esCuentaDemo(evento: APIGatewayProxyEventV2WithJWTAuthorizer): boolean {
  return correoDelUsuario(evento).endsWith("@vendemas.example");
}
