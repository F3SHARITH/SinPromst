// Lambda GET /adn · "El ADN de tus ventas" (Harold)
import { defineFunction } from "@aws-amplify/backend";

export const adn = defineFunction({
  name: "adn",
  entry: "./handler.ts",
  timeoutSeconds: 30,
  memoryMB: 256,
});
