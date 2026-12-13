// =====================================================================
// ConectarCaja.jsx · Conectar VendeMás con la caja que el negocio ya usa
// ---------------------------------------------------------------------
// (Sharith) Dos caminos: subir el archivo que exporta su caja, o una
// llave API para que su caja envíe cada venta sola. En construcción.
// =====================================================================

import { IconPlugConnected } from '@tabler/icons-react'

export default function ConectarCaja() {
  return (
    <section className="tarjeta vacio entrada">
      <IconPlugConnected size={40} stroke={1.5} aria-hidden="true" />
      <h2>Conectar mi caja</h2>
      <p>Pronto podrás conectar la caja que ya usas.</p>
    </section>
  )
}
