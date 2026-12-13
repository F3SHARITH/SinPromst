// Lambda del asistente de WhatsApp: responder, configuración, estadísticas y webhook de Meta
import { defineFunction } from "@aws-amplify/backend";

export const asistente = defineFunction({
  name: "asistente",
  entry: "./handler.mjs",
  timeoutSeconds: 28, // la IA + (la primera vez) leer los productos en Athena
  memoryMB: 512,
});
