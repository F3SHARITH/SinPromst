// =====================================================================
// Inventario.jsx · Qué falta y qué está por agotarse (para el EMPLEADO)
// ---------------------------------------------------------------------
// LO CONSTRUYE ANGEL (docs/tareas-angel.md, tarea 2).
// Datos: obtenerProductos() de api.js. El empleado NO recibe costos.
// Grupos: Agotados (0) · Por agotarse (≤ stock_minimo) · Todo el inventario.
// =====================================================================

import { IconBuildingWarehouse } from '@tabler/icons-react'

export default function Inventario() {
  return (
    <section className="tarjeta vacio entrada">
      <IconBuildingWarehouse size={40} stroke={1.5} aria-hidden="true" />
      <h2>Inventario</h2>
      <p>Pronto verás aquí qué productos faltan y cuáles están por agotarse.</p>
    </section>
  )
}
