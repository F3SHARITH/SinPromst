// =====================================================================
// cache.ts · Olvidar la caché del día de un negocio
// ---------------------------------------------------------------------
// Los reportes y las acciones se calculan 1 vez al día y se guardan en
// TablaCache. Si el negocio carga datos o registra una venta, la caché
// queda vieja: aquí se borra para que la próxima visita calcule de nuevo.
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { hoyColombia } from "./archivos-negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// reportes: "ventas30" y "clientes" (Athena, unos segundos)
// acciones: además las 5 acciones (Athena + IA, ~10 s): solo cuando cambian muchos datos
export async function olvidarCache(negocioId: string, incluirAcciones: boolean) {
  const hoy = hoyColombia();
  const nombres = ["ventas30", "clientes", ...(incluirAcciones ? ["acciones", "adn"] : [])];
  await Promise.all(nombres.map((nombre) => dynamo.send(new DeleteCommand({
    TableName: process.env.TABLA_CACHE,
    Key: { clave: `${negocioId}#${nombre}#${hoy}` },
  }))));
}
