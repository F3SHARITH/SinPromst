// =====================================================================
// reportes · Datos para las pantallas Clientes e Inicio
// ---------------------------------------------------------------------
//   GET /clientes         quién dejó de venir y los mejores clientes
//                         (consultas 03 y 05 de Harold, las mismas de las acciones)
//   GET /reportes/ventas  ventas por día de los últimos 30 días de datos
// Cada respuesta se guarda 1 día en la caché (DynamoDB): Athena corre
// una vez al día y no en cada visita.
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ejecutarConsulta } from "../../../backend/funciones/acciones-de-hoy/athena.mjs";
import { CONSULTAS_SQL } from "../../../backend/sql/consultas.mjs";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const json = (codigo, cuerpo) => ({ statusCode: codigo, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(cuerpo) });
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

// Lee de la caché del día; si no está, calcula con "calcular()" y la guarda
async function conCache(nombre, calcular) {
  const clave = `${nombre}#${hoy()}`;
  const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
  if (guardado.Item?.datos) return guardado.Item.datos;
  const datos = await calcular();
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_CACHE,
    Item: { clave, datos, expira: Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60 },
  }));
  return datos;
}

async function clientes() {
  // 1. Las dos consultas de Harold al mismo tiempo
  const [perdidos, mejores] = await Promise.all([
    ejecutarConsulta(CONSULTAS_SQL["03_cliente_perdido.sql"]),
    ejecutarConsulta(CONSULTAS_SQL["05_mejores_clientes.sql"]),
  ]);

  // 2. La consulta 05 repite al cliente si hay varios productos nuevos: se agrupan
  const porCliente = new Map();
  for (const fila of mejores) {
    const actual = porCliente.get(fila.cliente_id) ?? {
      cliente_id: fila.cliente_id, nombre: fila.nombre, total_gastado: Number(fila.total_gastado), productos_nuevos: [],
    };
    actual.productos_nuevos.push(fila.producto_nuevo);
    porCliente.set(fila.cliente_id, actual);
  }

  return {
    perdidos: perdidos.map((f) => ({
      cliente_id: f.cliente_id,
      nombre: f.nombre,
      dias_sin_volver: Number(f.dias_sin_volver),
      volvia_cada: Number(f.dias_promedio_entre_visitas),
      ultima_visita: f.ultima_visita,
    })),
    mejores: [...porCliente.values()],
  };
}

async function ventas30Dias() {
  // "Hoy" en los datos de demo es la última fecha con ventas (los datos terminan en una fecha fija)
  const filas = await ejecutarConsulta(`
    WITH ultima AS (SELECT MAX(CAST(fecha AS DATE)) AS dia FROM ventas)
    SELECT CAST(v.fecha AS DATE) AS dia,
           SUM(CAST(v.total AS BIGINT)) AS total,
           SUM(CASE WHEN v.canal = 'whatsapp' THEN CAST(v.total AS BIGINT) ELSE 0 END) AS total_whatsapp
    FROM ventas v CROSS JOIN ultima u
    WHERE CAST(v.fecha AS DATE) > u.dia - INTERVAL '30' DAY
    GROUP BY CAST(v.fecha AS DATE)
    ORDER BY dia`);
  return {
    dias: filas.map((f) => ({ dia: f.dia, total: Number(f.total), whatsapp: Number(f.total_whatsapp) })),
  };
}

export const handler = async (evento) => {
  try {
    // EventBridge (cada madrugada): deja listos los reportes del día
    if (evento?.precalentar) {
      await Promise.all([conCache("clientes", clientes), conCache("ventas30", ventas30Dias)]);
      console.log(JSON.stringify({ nivel: "info", evento: "reportes_precalentados" }));
      return { ok: true };
    }
    if (evento.routeKey === "GET /clientes") return json(200, await conCache("clientes", clientes));
    if (evento.routeKey === "GET /reportes/ventas") return json(200, await conCache("ventas30", ventas30Dias));
    return json(404, { error: "Ruta no encontrada" });
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "reportes_fallo", ruta: evento.routeKey, mensaje: error.message }));
    return json(502, { error: "No pudimos traer el reporte. Intenta de nuevo." });
  }
};
