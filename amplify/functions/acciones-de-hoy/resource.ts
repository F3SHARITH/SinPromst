// Lambda GET /acciones · "Tus 5 acciones de hoy" (Harold: H2 y H3)
import { defineFunction } from "@aws-amplify/backend";

export const accionesDeHoy = defineFunction({
  name: "acciones-de-hoy",
  entry: "./handler.mjs",
  timeoutSeconds: 30, // Athena + la IA pueden tardar unos segundos
  memoryMB: 512,
});
