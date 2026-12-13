// Lambda /solicitudes · "Quiero VendeMás para mi negocio" (POST pública) y la lista para el administrador (GET)
import { defineFunction } from "@aws-amplify/backend";

export const solicitudes = defineFunction({
  name: "solicitudes",
  entry: "./handler.ts",
  timeoutSeconds: 10,
  memoryMB: 256,
});
