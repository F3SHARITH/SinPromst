// =====================================================================
// Rutas.jsx · "Porteros" de las pantallas
// ---------------------------------------------------------------------
// RequiereSesion: si no hay sesión, manda al login.
// SoloRol:        si el rol no puede ver la pantalla, muestra "No tienes acceso".
// InicioSegunRol: el Admin VendeMás va a su Panel de control y el Empleado directo a la Caja
//                 (ninguno de los dos tiene el "Inicio" del dueño).
// (La seguridad de verdad está en la API: esto solo ordena la interfaz.)
// =====================================================================

import { Link, Navigate, useLocation } from 'react-router'
import { IconLock } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import { puedeVer } from './menu'

export function RequiereSesion({ children }) {
  const { usuario } = useSesion()
  const ubicacion = useLocation()
  if (!usuario) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />
  return children
}

export function SinAcceso() {
  return (
    <section className="vacio">
      <IconLock size={36} stroke={1.5} aria-hidden="true" />
      <h2>No tienes acceso a esta sección</h2>
      <p>Esta parte es de otro rol. Si la necesitas, pídele acceso al administrador de tu negocio.</p>
      <Link className="boton" to="/app">Volver al inicio</Link>
    </section>
  )
}

export function SoloRol({ ruta, children }) {
  const { rol } = useSesion()
  return puedeVer(rol, ruta) ? children : <SinAcceso />
}

export function InicioSegunRol({ children }) {
  const { esPlataforma, esColaborador } = useSesion()
  if (esPlataforma) return <Navigate to="/app/admin" replace />
  if (esColaborador) return <Navigate to="/app/caja" replace />
  return children
}
