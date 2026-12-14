// =====================================================================
// reportes · Datos para las pantallas Clientes e Inicio
// ---------------------------------------------------------------------
//   GET /clientes         quién dejó de venir y los mejores clientes
//                         (consultas 03 y 05 de Harold, las mismas de las acciones)
//   GET /reportes/ventas  ventas por día de los últimos 30 días (solo administrador:
//                         el colaborador no ve cifras de plata del negocio)
// Todo se calcula SOLO con los datos del negocio de quien pregunta.
// Cada respuesta se guarda 1 día en la caché (DynamoDB) con la clave
// "<negocio>#<reporte>#<fecha>": Athena corre una vez al día y no en cada visita.
// La Caja borra "ventas30" y "clientes" del día cuando registra una venta.
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { CONSULTAS_SQL } from "../../../backend/sql/consultas.mjs";
import { ejecutarDelNegocio, hoyEnColombia } from "../compartido/athena-negocio.mjs";
import { esAdministrador } from "../compartido/roles";
import { negocioDelUsuario, negociosActivos } from "../compartido/negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const json = (codigo, cuerpo) => ({ statusCode: codigo, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(cuerpo) });

// Lee de la caché del día; si no está, calcula con "calcular()" y la guarda
async function conCache(negocioId, nombre, calcular) {
  const clave = `${negocioId}#${nombre}#${hoyEnColombia()}`;
  const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
  if (guardado.Item?.datos) {
    const compatible = nombre !== "clientes"
      || (Array.isArray(guardado.Item.datos.frecuentes) && Array.isArray(guardado.Item.datos.grandes));
    if (compatible) return guardado.Item.datos;
  }
  const datos = await calcular(ejecutarDelNegocio(negocioId));
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_CACHE,
    Item: { clave, datos, expira: Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60 },
  }));
  return datos;
}

async function clientes(ejecutar) {
  // 1. Los cuatro grupos se calculan juntos para que Athena tarde menos.
  const [perdidos, mejores, frecuentes, grandes] = await Promise.all([
    ejecutar(CONSULTAS_SQL["03_cliente_perdido.sql"]),
    ejecutar(CONSULTAS_SQL["05_mejores_clientes.sql"]),
    ejecutar(CONSULTAS_SQL["06_clientes_frecuentes.sql"]),
    ejecutar(CONSULTAS_SQL["07_grandes_compradores.sql"]),
  ]);

  // 2. La consulta 05 repite al cliente si hay varios productos nuevos: se agrupan
  const porCliente = new Map();
  for (const fila of mejores) {
    const actual = porCliente.get(fila.cliente_id) ?? {
      cliente_id: fila.cliente_id, nombre: fila.nombre, telefono: fila.telefono ?? "", total_gastado: Number(fila.total_gastado), productos_nuevos: [],
    };
    actual.productos_nuevos.push(fila.producto_nuevo);
    porCliente.set(fila.cliente_id, actual);
  }

  const salida = {
    perdidos: perdidos.map((f) => ({
      cliente_id: f.cliente_id,
      nombre: f.nombre,
      telefono: f.telefono ?? "", // solo si el negocio lo cargó (con autorización del cliente)
      dias_sin_volver: Number(f.dias_sin_volver),
      volvia_cada: Number(f.dias_promedio_entre_visitas),
      ultima_visita: f.ultima_visita,
    })),
    mejores: [...porCliente.values()],
    frecuentes: frecuentes.map((f) => ({
      cliente_id: f.cliente_id,
      nombre: f.nombre,
      telefono: f.telefono ?? "",
      visitas_90d: Number(f.visitas_90d),
      ultima_visita: f.ultima_visita,
      total_90d: Number(f.total_90d),
    })),
    grandes: grandes.map((f) => ({
      cliente_id: f.cliente_id,
      nombre: f.nombre,
      telefono: f.telefono ?? "",
      compra_mayor: Number(f.compra_mayor),
      ticket_promedio: Number(f.ticket_promedio),
      total_90d: Number(f.total_90d),
    })),
  };
  return salida;
}

async function ventas30Dias(ejecutar) {
  // "hoy" lo pone athena-negocio.mjs: la fecha real (en la demo, su última venta)
  const filas = await ejecutar(`
    SELECT CAST(v.fecha AS DATE) AS dia,
           SUM(CAST(v.total AS BIGINT)) AS total,
           SUM(CASE WHEN v.canal = 'whatsapp' THEN CAST(v.total AS BIGINT) ELSE 0 END) AS total_whatsapp
    FROM ventas v CROSS JOIN hoy h
    WHERE CAST(v.fecha AS DATE) > h.fecha_hoy - INTERVAL '30' DAY
      AND CAST(v.fecha AS DATE) <= h.fecha_hoy
    GROUP BY CAST(v.fecha AS DATE)
    ORDER BY dia`);
  return {
    dias: filas.map((f) => ({ dia: f.dia, total: Number(f.total), whatsapp: Number(f.total_whatsapp) })),
  };
}

export const handler = async (evento) => {
  try {
    // EventBridge (cada madrugada): deja listos los reportes del día de cada negocio activo
    if (evento?.precalentar) {
      for (const negocioId of await negociosActivos()) {
        await Promise.all([conCache(negocioId, "clientes", clientes), conCache(negocioId, "ventas30", ventas30Dias)])
          .catch((error) => console.error(JSON.stringify({ nivel: "error", evento: "precalentar_fallo", negocio: negocioId, mensaje: error.message })));
      }
      console.log(JSON.stringify({ nivel: "info", evento: "reportes_precalentados" }));
      return { ok: true };
    }

    // 1. ¿De qué negocio es quien pregunta?
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return json(403, { error: "Tu usuario no pertenece a ningún negocio" });

    // 2. Cada ruta, con los datos de SU negocio
    if (evento.routeKey === "GET /clientes") {
      const datos = await conCache(miembro.negocioId, "clientes", clientes);
      if (!esAdministrador(evento)) {
        datos.frecuentes = datos.frecuentes.map(({ total_90d: _total, ...fila }) => fila);
        datos.grandes = datos.grandes.map(({ compra_mayor: _compra, ticket_promedio: _ticket, total_90d: _total, ...fila }) => fila);
      }
      return json(200, datos);
    }
    if (evento.routeKey === "GET /reportes/ventas") {
      if (!esAdministrador(evento)) return json(403, { error: "Tu rol no tiene acceso a esta acción" });
      return json(200, await conCache(miembro.negocioId, "ventas30", ventas30Dias));
    }
    return json(404, { error: "Ruta no encontrada" });
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "reportes_fallo", ruta: evento.routeKey, mensaje: error.message }));
    return json(502, { error: "No pudimos traer el reporte. Intenta de nuevo." });
  }
};
