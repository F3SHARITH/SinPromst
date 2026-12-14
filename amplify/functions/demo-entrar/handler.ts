// =====================================================================
// demo-entrar · POST /demo/entrar   { "rol": "administrador" | "colaborador" | "plataforma" }
// ---------------------------------------------------------------------
// Permite que el jurado pruebe la app SIN registrarse y SIN que la
// contraseña de las cuentas demo llegue al navegador:
//   1. lee la contraseña de la cuenta demo en SSM Parameter Store (cifrada)
//   2. inicia sesión en Cognito desde el servidor
//   3. devuelve los tokens, igual que un login normal
// Las contraseñas las crea scripts/crear-usuarios-demo.mjs: nunca están
// en el código ni en el repositorio.
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { CognitoIdentityProviderClient, AdminInitiateAuthCommand } from "@aws-sdk/client-cognito-identity-provider";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";

const cognito = new CognitoIdentityProviderClient({});
const ssm = new SSMClient({});

// Cada rol de demo: su correo y dónde está guardada su contraseña
const CUENTAS: Record<string, { correo: string; parametro: string }> = {
  administrador: { correo: "demo-admin@vendemas.example", parametro: "/vendemas/demo/administrador" },
  colaborador: { correo: "demo-colaborador@vendemas.example", parametro: "/vendemas/demo/colaborador" },
  // Admin VendeMás del jurado: ve la consola completa, pero solo cambia datos de ejemplo (ver esAdminDemo)
  plataforma: { correo: "demo-vendemas@vendemas.example", parametro: "/vendemas/demo/plataforma" },
};

// Las contraseñas se guardan en memoria mientras la Lambda siga "despierta",
// así no se le pregunta a SSM en cada clic.
const clavesEnMemoria = new Map<string, string>();

async function leerClave(parametro: string): Promise<string> {
  const guardada = clavesEnMemoria.get(parametro);
  if (guardada) return guardada;
  const respuesta = await ssm.send(new GetParameterCommand({ Name: parametro, WithDecryption: true }));
  const clave = respuesta.Parameter?.Value ?? "";
  if (clave) clavesEnMemoria.set(parametro, clave);
  return clave;
}

export const handler: APIGatewayProxyHandlerV2 = async (evento) => {
  // 1. Leer y validar el rol pedido
  let rol = "";
  try {
    rol = String(leerCuerpoJson(evento).rol ?? "");
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }
  const cuenta = CUENTAS[rol];
  if (!cuenta) return responderError(400, "El rol debe ser administrador, colaborador o plataforma");

  try {
    // 2. Buscar la contraseña de la cuenta demo
    const clave = await leerClave(cuenta.parametro);
    if (!clave) return responderError(503, "La demo todavía no está configurada");

    // 3. Iniciar sesión en Cognito del lado del servidor
    const sesion = await cognito.send(new AdminInitiateAuthCommand({
      UserPoolId: process.env.USER_POOL_ID,
      ClientId: process.env.CLIENT_ID,
      AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
      AuthParameters: { USERNAME: cuenta.correo, PASSWORD: clave },
    }));
    const tokens = sesion.AuthenticationResult;
    if (!tokens?.IdToken) throw new Error("Cognito no devolvió tokens");

    registrar("info", "demo_entrar", { rol });
    return responder(200, {
      id_token: tokens.IdToken,
      refresh_token: tokens.RefreshToken,
      expira_en: tokens.ExpiresIn,
    });
  } catch (error) {
    // Si la contraseña cambió, se olvida la guardada para leerla de nuevo
    clavesEnMemoria.delete(cuenta.parametro);
    registrar("error", "demo_entrar_fallo", { rol, mensaje: (error as Error).name });
    return responderError(502, "No pudimos abrir la demo. Intenta de nuevo en un momento.");
  }
};
