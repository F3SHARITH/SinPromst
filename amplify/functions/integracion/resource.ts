// Lambda de la integración: conectar VendeMás con la caja que el negocio ya usa (llave API)
import { defineFunction } from "@aws-amplify/backend";

export const integracion = defineFunction({
  name: "integracion",
  entry: "./handler.ts",
  timeoutSeconds: 20,
  memoryMB: 256,
});
