// Lambda /pqr · Peticiones, Quejas y Reclamos: usuarios, visitantes y el Admin VendeMás
import { defineFunction } from "@aws-amplify/backend";

export const pqr = defineFunction({
  name: "pqr",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
