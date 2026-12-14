// Lambda POST /analizar-chat · "Analiza un chat" con IA 
// (código de Harold en backend/funciones/analizar-chat)
import { defineFunction } from "@aws-amplify/backend";

export const analizarChat = defineFunction({
  name: "analizar-chat",
  entry: "./handler.ts",
  timeoutSeconds: 60, // Textract y Bedrock procesan imágenes y chats largos
  memoryMB: 512,
});
