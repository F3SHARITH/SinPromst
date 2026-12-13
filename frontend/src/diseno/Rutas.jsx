// =====================================================================
// Rutas.jsx · "Porteros" de las pantallas
// ---------------------------------------------------------------------
// RequiereSesion: si no hay sesión, manda al login.
// SoloAdmin:      si el usuario es colaborador, muestra "No tienes acceso".
// (La seguridad de verdad está en la API: esto solo ordena la interfaz.)
// =====================================================================

import { Link, Navigate, useLocation } from 'react-router'
import { IconLock } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'

export function RequiereSesion({ children }) {
  const { usuario } = useSesion()
  const ubicacion = useLocation()
  if (!usuario) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />
  return children
}

export function SoloAdmin({ children }) {
  const { esAdministrador } = useSesion()
  if (esAdministrador) return children
  return (
    <section className="vacio">
      <IconLock size={36} stroke={1.5} aria-hidden="true" />
      <h2>No tienes acceso a esta sección</h2>
      <p>Esta parte es para el administrador del negocio. Si la necesitas, pídele acceso.</p>
      <Link className="boton" to="/app">Volver al inicio</Link>
    </section>
  )
}
