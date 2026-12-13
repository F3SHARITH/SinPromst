// =====================================================================
// App.jsx · Las rutas (pantallas) de VendeMás
// ---------------------------------------------------------------------
//   /             inicio público animado (con el formulario "Quiero VendeMás")
//   /entrar       login con cuenta o con las cuentas demo
//   /app/...      la app, solo con sesión. Algunas pantallas, solo administrador.
// Carga por partes ("code splitting"): el inicio público solo descarga SU
// código. Cada pantalla de la app se descarga la primera vez que se abre
// (lazy). Así el inicio carga rápido en celulares lentos.
// =====================================================================

import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ProveedorSesion } from './sesion/SesionContexto'
import { ProveedorAvisos } from './diseno/Avisos'
import { RequiereSesion, SoloAdmin } from './diseno/Rutas'
import InicioPublico from './paginas/publico/InicioPublico'

// Se descargan solo cuando se necesitan
const Entrar = lazy(() => import('./paginas/Entrar'))
const Layout = lazy(() => import('./diseno/Layout'))
const Inicio = lazy(() => import('./paginas/Inicio'))
const AccionesHoy = lazy(() => import('./paginas/AccionesHoy'))
const Asistente = lazy(() => import('./paginas/asistente/Asistente'))
const Adn = lazy(() => import('./paginas/Adn'))
const Clientes = lazy(() => import('./paginas/Clientes'))
const SubirVentas = lazy(() => import('./paginas/SubirVentas'))
const MiNegocio = lazy(() => import('./paginas/MiNegocio'))
const Equipo = lazy(() => import('./paginas/Equipo'))

// Mientras llega el código de una pantalla: una franja suave (sin parpadeos raros)
function Cargando() {
  return <div className="esqueleto" style={{ height: 4, borderRadius: 0 }} role="status" aria-label="Cargando" />
}

export default function App() {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>
        <BrowserRouter>
          <Suspense fallback={<Cargando />}>
            <Routes>
              <Route path="/" element={<InicioPublico />} />
              <Route path="/entrar" element={<Entrar />} />

              <Route path="/app" element={<RequiereSesion><Layout /></RequiereSesion>}>
                <Route index element={<Inicio />} />
                <Route path="acciones" element={<AccionesHoy />} />
                <Route path="asistente" element={<Asistente />} />
                <Route path="adn" element={<Adn />} />
                <Route path="clientes" element={<Clientes />} />
                <Route path="subir-ventas" element={<SoloAdmin><SubirVentas /></SoloAdmin>} />
                <Route path="negocio" element={<SoloAdmin><MiNegocio /></SoloAdmin>} />
                <Route path="equipo" element={<SoloAdmin><Equipo /></SoloAdmin>} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ProveedorAvisos>
    </ProveedorSesion>
  )
}
