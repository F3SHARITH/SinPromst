// =====================================================================
// Pedidos.jsx · Los pedidos que llegan por Telegram (Empleado)
// ---------------------------------------------------------------------
// El empleado los alista y les cambia el estado. Es la misma lista del
// Asistente del dueño, en modo de solo lectura de la configuración.
// =====================================================================

import Telegram from './asistente/Telegram'
import './asistente/asistente.css'

export default function Pedidos() {
  return (
    <>
      <h1 className="pagina__titulo">Pedidos</h1>
      <p className="pagina__bajada">Los pedidos que los clientes hacen por el bot de Telegram del negocio. Alístalos y marca su estado.</p>
      <Telegram soloLectura />
    </>
  )
}
