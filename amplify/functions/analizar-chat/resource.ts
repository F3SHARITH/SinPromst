// Lambda POST /analizar-chat · "Analiza un chat" con IA 
// (código de Harold en backend/funciones/analizar-chat)
import { defineFunction } from "@aws-amplify/backend";

export const analizarChat = defineFunction({
  name: "analizar-chat",
  entry: "../../../backend/funciones/analizar-chat/handler.mjs",
  timeoutSeconds: 30, // la IA puede tardar unos segundos en responder
  memoryMB: 256,
});
