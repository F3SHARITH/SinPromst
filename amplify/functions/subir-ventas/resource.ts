// POST /subir-ventas · guarda ventas en S3 (Sharith)
import { defineFunction } from "@aws-amplify/backend";

export const subirVentas = defineFunction({
    name: "subir-ventas",
    entry: "./handler.ts",
    timeoutSeconds: 30,
    memoryMB: 256,
});
