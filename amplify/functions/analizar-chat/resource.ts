// Lambda POST /analizar-chat · "Analiza un chat" con IA (Harold: H4)
import { defineFunction } from "@aws-amplify/backend";

export const analizarChat = defineFunction({
  name: "analizar-chat",
  entry: "./handler.ts",
  timeoutSeconds: 30, // la IA puede tardar unos segundos en responder
  memoryMB: 256,
});
