// =====================================================================
// analizar-chat · POST /analizar-chat
// ---------------------------------------------------------------------
// VERSIÓN INICIAL (Sharith): ya valida la entrada como dice el contrato
// y devuelve la respuesta de ejemplo.
// Harold agrega la llamada a Bedrock (gpt-oss-120b) en el paso 3 (H4).
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import ejemplo from "../../../docs/ejemplos/analizar-chat.json";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";

const MAXIMO_CARACTERES = 5000;

export const handler: APIGatewayProxyHandlerV2 = async (evento) => {
  // 1. Leer el cuerpo (debe ser JSON con el campo "texto")
  let texto = "";
  try {
    texto = String(leerCuerpoJson(evento).texto ?? "").trim();
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }

  // 2. Validar, igual que en docs/contrato.md
  if (!texto) return responderError(400, "Pega un chat para analizar");
  if (texto.length > MAXIMO_CARACTERES) {
    return responderError(400, "El chat es muy largo (máx. 5.000 caracteres)");
  }

  // 3. Analizar el chat (por ahora, la respuesta de ejemplo)
  registrar("info", "chat_analizado", { caracteres: texto.length });
  return responder(200, ejemplo.respuesta);
};
