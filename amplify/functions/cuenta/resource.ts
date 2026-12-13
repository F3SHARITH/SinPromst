// Lambda de la cuenta: quién soy, términos, guía de primer uso y "Borrar mis datos"
import { defineFunction } from "@aws-amplify/backend";

export const cuenta = defineFunction({
  name: "cuenta",
  entry: "./handler.ts",
  timeoutSeconds: 20,
  memoryMB: 256,
});
