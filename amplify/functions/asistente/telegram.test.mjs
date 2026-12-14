import test from "node:test";
import assert from "node:assert/strict";
import {
  agregarAlCarrito, opcionesDeProducto, productosParecidos, promptSugerencias,
  resumenCarrito, sinAcentos,
} from "./telegram.mjs";

const productos = [
  { producto_id: "AR1", nombre: "Arroz Diana 1 kg", inventario_actual: "10", precio: "3500" },
  { producto_id: "AR2", nombre: "Arroz integral 1 kg", inventario_actual: "5", precio: "4200" },
  { producto_id: "AR3", nombre: "Arroz Diana 500 g", inventario_actual: "0", precio: "2100" },
  { producto_id: "LE1", nombre: "Leche entera 1 L", inventario_actual: "8", precio: "4800" },
];

test("normaliza tildes y mayúsculas para comparar nombres", () => {
  assert.equal(sinAcentos("LÁCTEOS Entera"), "lacteos entera");
});

test("sugiere nombres parecidos y excluye productos agotados", () => {
  const resultado = productosParecidos("Arros Diana 1 kg", productos);
  assert.ok(resultado.some((p) => p.producto_id === "AR1"));
  assert.ok(resultado.every((p) => Number(p.inventario_actual) > 0));
});

test("elige coincidencia exacta disponible y propone reemplazos si está agotada", () => {
  const exacto = opcionesDeProducto("ARROZ DIANA 1 KG", productos);
  assert.equal(exacto.producto.producto_id, "AR1");

  const agotado = opcionesDeProducto("Arroz Diana 500 g", productos);
  assert.equal(agotado.agotado.producto_id, "AR3");
  assert.ok(agotado.sugerencias.some((p) => p.producto_id === "AR1"));
  assert.ok(agotado.sugerencias.every((p) => Number(p.inventario_actual) > 0));
});

test("las sugerencias indican cómo elegir o descartar sin agregar automáticamente", () => {
  const mensaje = promptSugerencias("arroz de 500 g", productosParecidos("Arroz Diana 500 g", productos));
  assert.match(mensaje, /1\./);
  assert.match(mensaje, /Escribe 0 o “ninguna”/);
});

test("el carrito suma cantidades repetidas y muestra el total estimado", () => {
  const sesion = { carrito: [] };
  agregarAlCarrito(sesion, productos[0], 2);
  agregarAlCarrito(sesion, productos[0], 1);
  agregarAlCarrito(sesion, productos[3], 2);

  assert.equal(sesion.carrito.length, 2);
  assert.equal(sesion.carrito[0].cantidad, 3);
  assert.equal(sesion.carrito[0].total, 10500);
  assert.match(resumenCarrito(sesion), /Total estimado: \$20\.100/);
});
