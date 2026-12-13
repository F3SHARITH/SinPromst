// Lambda de reportes: GET /clientes y GET /reportes/ventas (consultas de Athena con caché diaria)
import { defineFunction } from "@aws-amplify/backend";

export const reportes = defineFunction({
  name: "reportes",
  entry: "./handler.mjs",
  timeoutSeconds: 28,
  memoryMB: 512,
});
