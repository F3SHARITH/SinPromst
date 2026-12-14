// Lambda POST /analizar-chat · "Analiza un chat" con IA 
// (código de Harold en backend/funciones/analizar-chat)
import { defineFunction } from "@aws-amplify/backend";

export const analizarChat = defineFunction({
  name: "analizar-chat",
  entry: "./handler.ts",
  // Rekognition y Bedrock procesan imágenes y chats largos. 29 s: API Gateway corta a los 30 s,
  // así que esperar más no serviría (la persona ya habría recibido un error).
  timeoutSeconds: 29,
  memoryMB: 512,
});
