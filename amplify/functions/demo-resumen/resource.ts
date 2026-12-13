// Lambda GET /demo/resumen · el dato en vivo del inicio público (solo lee la caché)
import { defineFunction } from "@aws-amplify/backend";

export const demoResumen = defineFunction({
  name: "demo-resumen",
  entry: "./handler.ts",
  timeoutSeconds: 5,
  memoryMB: 128,
});
