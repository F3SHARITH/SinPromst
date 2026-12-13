// Lambda GET /equipo · quién tiene acceso al negocio (solo administradores)
import { defineFunction } from "@aws-amplify/backend";

export const equipo = defineFunction({
  name: "equipo",
  entry: "./handler.ts",
  timeoutSeconds: 10,
  memoryMB: 256,
});
