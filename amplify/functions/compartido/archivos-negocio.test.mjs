// Pruebas unitarias del CSV de cada negocio (no necesitan AWS). Correr: npm run unitarias
import { test } from "node:test";
import assert from "node:assert/strict";
import { aCsv, carpeta, desdeCsv } from "./archivos-negocio.ts";

test("un nombre con coma y comillas va y vuelve igual", () => {
  const filas = [{ producto_id: "P1", nombre: 'Pan, "tajado"', categoria: "Panadería", costo: "1", precio: "2", inventario_actual: "3" }];
  const columnas = ["producto_id", "nombre", "categoria", "costo", "precio", "inventario_actual"];
  const texto = aCsv(columnas, filas);
  assert.match(texto, /"Pan, ""tajado"""/);
  assert.deepEqual(desdeCsv(texto), filas);
});

test("lee CSV con saltos de línea de Windows y líneas vacías", () => {
  assert.deepEqual(desdeCsv("a,b\r\n1,2\r\n\r\n3,4\r\n"), [{ a: "1", b: "2" }, { a: "3", b: "4" }]);
});

test("la carpeta de un negocio solo acepta ids válidos (nunca sale de su carpeta)", () => {
  assert.equal(carpeta("ventas", "n-ab12cd34"), "vendemas-n/ventas/negocio=n-ab12cd34/");
  assert.throws(() => carpeta("ventas", "../demo"), /Negocio inválido/);
  assert.throws(() => carpeta("ventas", "n-ab12cd34/../../x"), /Negocio inválido/);
});
