// Lambda de la Caja: productos, clientes y registro de ventas (administrador y colaborador)
import { defineFunction } from "@aws-amplify/backend";

export const caja = defineFunction({
  name: "caja",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
