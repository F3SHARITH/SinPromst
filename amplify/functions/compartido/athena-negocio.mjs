// =====================================================================
// athena-negocio.mjs · Consultas de Athena que SOLO ven un negocio
// ---------------------------------------------------------------------
// Los datos de todos los negocios viven en las mismas tablas de Athena
// (ventas_n, productos_n, clientes_n, chats_n), separados por la
// partición "negocio" (carpetas negocio=<id> en S3).
//
// Truco para no reescribir las consultas de Harold: antes de cada
// consulta ponemos un WITH que "tapa" las tablas con la versión filtrada:
//
//   WITH ventas AS (SELECT * FROM ventas_n WHERE negocio = 'n-ab12cd34'),
//        productos AS (...), clientes AS (...), chats AS (...),
//        hoy AS (SELECT DATE '2026-12-13' AS fecha_hoy)
//   <consulta original>
//
// En Athena, un nombre del WITH gana sobre el de una tabla, así la
// consulta original escribe "FROM ventas" pero solo ve las de ese negocio.
// Además, las tablas *_n usan "proyección inyectada": Athena RECHAZA
// cualquier consulta que no diga negocio = '...'. Doble seguridad.
// =====================================================================

import { ejecutarConsulta } from "../../../backend/funciones/acciones-de-hoy/athena.mjs";

export const ID_NEGOCIO_VALIDO = /^(demo|n-[a-z0-9]{8})$/;
const TABLAS = ["ventas", "productos", "clientes", "chats"];

// Fecha de hoy en Colombia (AAAA-MM-DD)
export function hoyEnColombia() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

// Quita los comentarios "-- ..." y espacios del principio, para saber si la consulta empieza con WITH
function sinComentariosIniciales(sql) {
  return sql.replace(/^(\s*--[^\n]*\n)*\s*/, "");
}

// Arma la consulta filtrada por negocio. Lanza un error si el id no es válido.
export function consultaDelNegocio(sql, negocioId, fechaHoy = hoyEnColombia()) {
  // 1. Validar el id: nunca debe llegar al SQL algo distinto de "demo" o "n-xxxxxxxx"
  if (!ID_NEGOCIO_VALIDO.test(String(negocioId))) throw new Error("Negocio inválido");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaHoy)) throw new Error("Fecha inválida");

  // 2. "Hoy": la fecha real para un negocio real. La demo tiene ventas de fechas pasadas,
  //    así que para ella "hoy" es su última venta (si no, todo saldría "viejo").
  const hoy = negocioId === "demo"
    ? "hoy AS (SELECT MAX(CAST(fecha AS DATE)) AS fecha_hoy FROM ventas)"
    : `hoy AS (SELECT DATE '${fechaHoy}' AS fecha_hoy)`;

  // 3. Las tablas "tapadas" con el filtro del negocio.
  //    En "productos" quedan solo los PRODUCTOS: un servicio (corte de pelo, domicilio…)
  //    no tiene existencias, y las consultas de inventario convierten esa columna a número.
  const extra = { productos: " AND coalesce(tipo, '') <> 'servicio'" };
  const filtros = TABLAS.map((tabla) => `${tabla} AS (SELECT * FROM ${tabla}_n WHERE negocio = '${negocioId}'${extra[tabla] ?? ""})`);
  const prefijo = `WITH ${[...filtros, hoy].join(",\n     ")}`;

  // 4. Si la consulta ya tenía su propio WITH, se unen con una coma
  const limpia = sinComentariosIniciales(sql);
  if (/^WITH\b/i.test(limpia)) return `${prefijo},\n${limpia.replace(/^WITH\b/i, "")}`;
  return `${prefijo}\n${limpia}`;
}

// Devuelve una función "ejecutar(sql)" que siempre consulta solo ese negocio.
// Se le pasa al código de Harold (createHandler) en lugar de ejecutarConsulta.
export function ejecutarDelNegocio(negocioId) {
  return (sql) => ejecutarConsulta(consultaDelNegocio(sql, negocioId));
}
