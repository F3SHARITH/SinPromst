// Lambda POST /acciones/{id}/hecha · guarda en DynamoDB (Sharith: T5)
import { defineFunction } from "@aws-amplify/backend";

export const marcarHecha = defineFunction({
  name: "marcar-hecha",
  entry: "./handler.ts",
  timeoutSeconds: 10,
  memoryMB: 256,
});
