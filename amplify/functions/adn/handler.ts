// =====================================================================
// adn · GET /adn
// ---------------------------------------------------------------------
// VERSIÓN INICIAL (Sharith): devuelve el ejemplo del contrato, que ya
// tiene los números reales de los datos de prueba (datos/README.md).
// Harold lo cambia por consultas a la tabla "chats" en Athena.
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import ejemplo from "../../../docs/ejemplos/adn.json";
import { responder, registrar } from "../compartido/respuestas";

export const handler: APIGatewayProxyHandlerV2 = async () => {
  registrar("info", "adn_consultado", { hallazgos: ejemplo.hallazgos.length });
  return responder(200, ejemplo);
};
