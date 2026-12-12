import {
  AthenaClient,
  GetQueryExecutionCommand,
  GetQueryResultsCommand,
  StartQueryExecutionCommand,
} from "@aws-sdk/client-athena";

const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-2";
const DATABASE = process.env.ATHENA_DATABASE || "vendemas";
const WORKGROUP = process.env.ATHENA_WORKGROUP || "primary";
const OUTPUT_LOCATION = process.env.ATHENA_OUTPUT_LOCATION
  || "s3://vendemas-datos-279837165025-20261212/athena-results/";
const MAX_WAIT_MS = Number(process.env.ATHENA_MAX_WAIT_MS || 120_000);
const POLL_INTERVAL_MS = Number(process.env.ATHENA_POLL_INTERVAL_MS || 1_000);

const athena = new AthenaClient({ region: REGION });

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function leerValor(celda) {
  return celda?.VarCharValue ?? null;
}

/** Ejecuta una consulta en Athena y devuelve sus filas como objetos por columna. */
export async function ejecutarConsulta(sql) {
  const inicio = Date.now();
  const inicioConsulta = await athena.send(new StartQueryExecutionCommand({
    QueryString: sql,
    QueryExecutionContext: {
      Catalog: "AwsDataCatalog",
      Database: DATABASE,
    },
    WorkGroup: WORKGROUP,
    ResultConfiguration: { OutputLocation: OUTPUT_LOCATION },
  }));
  const queryExecutionId = inicioConsulta.QueryExecutionId;
  if (!queryExecutionId) throw new Error("Athena no devolvió el identificador de consulta.");

  while (true) {
    const consulta = await athena.send(new GetQueryExecutionCommand({ QueryExecutionId: queryExecutionId }));
    const estado = consulta.QueryExecution?.Status?.State;

    if (estado === "SUCCEEDED") break;
    if (estado === "FAILED" || estado === "CANCELLED") {
      const motivo = consulta.QueryExecution?.Status?.StateChangeReason || "sin detalle";
      throw new Error(`Athena terminó en estado ${estado}: ${motivo}`);
    }
    if (Date.now() - inicio >= MAX_WAIT_MS) {
      throw new Error(`La consulta ${queryExecutionId} superó el tiempo máximo de espera.`);
    }

    await esperar(POLL_INTERVAL_MS);
  }

  const filas = [];
  let nextToken;
  let columnas;
  do {
    const pagina = await athena.send(new GetQueryResultsCommand({
      QueryExecutionId: queryExecutionId,
      ...(nextToken ? { NextToken: nextToken } : {}),
    }));
    const filasPagina = pagina.ResultSet?.Rows || [];

    if (!columnas) {
      columnas = (pagina.ResultSet?.ResultSetMetadata?.ColumnInfo || []).map((columna) => columna.Name);
      // Athena incluye los nombres de columna como primera fila del primer resultado.
      if (filasPagina.length && filasPagina[0].Data?.map(leerValor).join("|") === columnas.join("|")) {
        filasPagina.shift();
      }
    }

    for (const fila of filasPagina) {
      const valores = fila.Data || [];
      filas.push(Object.fromEntries(columnas.map((nombre, indice) => [nombre, leerValor(valores[indice])] )));
    }
    nextToken = pagina.NextToken;
  } while (nextToken);

  return filas;
}
