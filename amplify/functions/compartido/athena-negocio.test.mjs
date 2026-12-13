// Pruebas unitarias de consultaDelNegocio (no necesitan AWS).
// Correr: npm run unitarias
import { test } from "node:test";
import assert from "node:assert/strict";
import { consultaDelNegocio } from "./athena-negocio.mjs";

test("una consulta sin WITH queda filtrada por el negocio", () => {
  const sql = consultaDelNegocio("SELECT COUNT(*) FROM ventas", "n-ab12cd34", "2026-12-13");
  assert.match(sql, /^WITH ventas AS \(SELECT \* FROM ventas_n WHERE negocio = 'n-ab12cd34'\)/);
  assert.match(sql, /hoy AS \(SELECT DATE '2026-12-13' AS fecha_hoy\)/);
  assert.match(sql, /\nSELECT COUNT\(\*\) FROM ventas$/);
});

test("una consulta con WITH y comentarios se une con una coma", () => {
  const sql = consultaDelNegocio("-- comentario\n-- otro\nWITH x AS (SELECT 1)\nSELECT * FROM x", "n-ab12cd34", "2026-12-13");
  assert.match(sql, /fecha_hoy\),\n x AS \(SELECT 1\)/);
  assert.equal((sql.match(/\bWITH\b/g) ?? []).length, 1);
});

test("la demo usa su última venta como 'hoy'", () => {
  const sql = consultaDelNegocio("SELECT 1", "demo");
  assert.match(sql, /hoy AS \(SELECT MAX\(CAST\(fecha AS DATE\)\) AS fecha_hoy FROM ventas\)/);
});

test("rechaza un id de negocio con algo raro (inyección de SQL)", () => {
  assert.throws(() => consultaDelNegocio("SELECT 1", "n-ab12cd34' OR '1'='1"), /Negocio inválido/);
  assert.throws(() => consultaDelNegocio("SELECT 1", ""), /Negocio inválido/);
  assert.throws(() => consultaDelNegocio("SELECT 1", "N-AB12CD34"), /Negocio inválido/);
});

test("las consultas de inventario solo ven PRODUCTOS (los servicios no tienen existencias)", () => {
  const sql = consultaDelNegocio("SELECT 1", "n-ab12cd34", "2026-12-13");
  assert.match(sql, /productos AS \(SELECT \* FROM productos_n WHERE negocio = 'n-ab12cd34' AND coalesce\(tipo, ''\) <> 'servicio'\)/);
  assert.match(sql, /ventas AS \(SELECT \* FROM ventas_n WHERE negocio = 'n-ab12cd34'\)/);
});
