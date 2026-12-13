// Lambda POST /demo/entrar · inicia sesión con una cuenta de demo (botones "Probar como…")
import { defineFunction } from "@aws-amplify/backend";

export const demoEntrar = defineFunction({
  name: "demo-entrar",
  entry: "./handler.ts",
  timeoutSeconds: 10,
  memoryMB: 256,
});
