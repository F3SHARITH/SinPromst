// Pruebas unitarias de la revisión del correo (no necesitan AWS). Correr: npm run unitarias
import { test } from "node:test";
import assert from "node:assert/strict";
import { dominioRecibeCorreos, esCorreoDePrueba } from "./correo.ts";

test("los dominios .example se reconocen como de prueba", () => {
  assert.equal(esCorreoDePrueba("ana@vendemas.example"), true);
  assert.equal(esCorreoDePrueba("ana@gmail.com"), false);
});

test("un correo de prueba no le pregunta al DNS y se acepta", async () => {
  assert.equal(await dominioRecibeCorreos("prueba@sinpromst.example"), "recibe");
});

test("un correo sin dominio no recibe correos", async () => {
  assert.equal(await dominioRecibeCorreos("ana"), "no_recibe");
});
