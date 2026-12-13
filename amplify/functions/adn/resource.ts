// Lambda GET /adn · "El ADN de tus ventas" calculado en vivo con Athena (caché diaria)
import { defineFunction } from "@aws-amplify/backend";

export const adn = defineFunction({
  name: "adn",
  entry: "./handler.mjs",
  timeoutSeconds: 30,
  memoryMB: 256,
});
