// =====================================================================
// App.jsx · Las rutas (pantallas) de VendeMás
// ---------------------------------------------------------------------
//   /                    inicio público animado (con "Solicitar acceso")
//   /terminos, /privacidad  textos legales (públicos)
//   /entrar              login con cuenta o con las cuentas demo
//   /app/...             la app, solo con sesión. Cada pantalla dice qué ROL la ve (diseno/menu.js).
// Carga por partes ("code splitting"): el inicio público solo descarga SU
// código. Cada pantalla de la app se descarga la primera vez que se abre
// (lazy). Así el inicio carga rápido en celulares lentos.
// =====================================================================

import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ProveedorSesion } from './sesion/SesionContexto'
import { ProveedorAvisos } from './diseno/Avisos'
import { InicioSegunRol, RequiereSesion, SoloRol } from './diseno/Rutas'
import InicioPublico from './paginas/publico/InicioPublico'

// Se descargan solo cuando se necesitan
const Entrar = lazy(() => import('./paginas/Entrar'))
const Registro = lazy(() => import('./paginas/Registro'))
const Terminos = lazy(() => import('./paginas/publico/Legal').then((m) => ({ default: m.Terminos })))
const Privacidad = lazy(() => import('./paginas/publico/Legal').then((m) => ({ default: m.Privacidad })))
const Layout = lazy(() => import('./diseno/Layout'))
const Inicio = lazy(() => import('./paginas/Inicio'))
const Caja = lazy(() => import('./paginas/Caja'))
const PedidosCanales = lazy(() => import('./paginas/PedidosCanales'))
const AccionesHoy = lazy(() => import('./paginas/AccionesHoy'))
const Asistente = lazy(() => import('./paginas/asistente/Asistente'))
const Adn = lazy(() => import('./paginas/Adn'))
const Clientes = lazy(() => import('./paginas/Clientes'))
const Productos = lazy(() => import('./paginas/Productos'))
const Inventario = lazy(() => import('./paginas/Inventario'))
const ConectarCaja = lazy(() => import('./paginas/ConectarCaja'))
const Pqr = lazy(() => import('./paginas/pqr/Pqr'))
const PqrAdmin = lazy(() => import('./paginas/pqr/PqrAdmin'))
const PqrPublica = lazy(() => import('./paginas/pqr/PqrPublica'))
const PanelAdmin = lazy(() => import('./paginas/admin/PanelAdmin'))
const UsoPlataforma = lazy(() => import('./paginas/admin/UsoPlataforma'))
// "Por aprobar" se abre dentro de Empresas clientes (misma pantalla, otra pestaña)
const EmpresasPorAprobar = () => <Negocios vistaInicial="por-aprobar" />
const CargarDatos = lazy(() => import('./paginas/CargarDatos'))
const MiNegocio = lazy(() => import('./paginas/MiNegocio'))
const Equipo = lazy(() => import('./paginas/Equipo'))
const Negocios = lazy(() => import('./paginas/Negocios'))

// Mientras llega el código de una pantalla: una franja suave (sin parpadeos raros)
function Cargando() {
  return <div className="esqueleto" style={{ height: 4, borderRadius: 0 }} role="status" aria-label="Cargando" />
}

// Cada pantalla de la app con su "portero" de rol
const pantalla = (ruta, Componente) => <SoloRol ruta={ruta}><Componente /></SoloRol>

export default function App() {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>
        <BrowserRouter>
          <Suspense fallback={<Cargando />}>
            <Routes>
              <Route path="/" element={<InicioPublico />} />
              <Route path="/terminos" element={<Terminos />} />
              <Route path="/privacidad" element={<Privacidad />} />
              <Route path="/entrar" element={<Entrar />} />
              <Route path="/registro" element={<Registro />} />
              <Route path="/pqr" element={<PqrPublica />} />

              <Route path="/app" element={<RequiereSesion><Layout /></RequiereSesion>}>
                <Route index element={<InicioSegunRol>{pantalla('/app', Inicio)}</InicioSegunRol>} />
                <Route path="caja" element={pantalla('/app/caja', Caja)} />
                <Route path="pedidos" element={pantalla('/app/pedidos', PedidosCanales)} />
                <Route path="acciones" element={pantalla('/app/acciones', AccionesHoy)} />
                <Route path="asistente" element={pantalla('/app/asistente', Asistente)} />
                <Route path="clientes" element={pantalla('/app/clientes', Clientes)} />
                <Route path="adn" element={pantalla('/app/adn', Adn)} />
                <Route path="productos" element={pantalla('/app/productos', Productos)} />
                <Route path="inventario" element={pantalla('/app/inventario', Inventario)} />
                <Route path="conectar-caja" element={pantalla('/app/conectar-caja', ConectarCaja)} />
                <Route path="pqr" element={pantalla('/app/pqr', Pqr)} />
                <Route path="pqr-admin" element={pantalla('/app/pqr-admin', PqrAdmin)} />
                <Route path="cargar-datos" element={pantalla('/app/cargar-datos', CargarDatos)} />
                <Route path="subir-ventas" element={<Navigate to="/app/cargar-datos?tipo=ventas" replace />} />
                <Route path="negocio" element={pantalla('/app/negocio', MiNegocio)} />
                <Route path="equipo" element={pantalla('/app/equipo', Equipo)} />
                <Route path="negocios" element={pantalla('/app/negocios', Negocios)} />
                <Route path="admin" element={pantalla('/app/admin', PanelAdmin)} />
                <Route path="admin/solicitudes" element={pantalla('/app/admin/solicitudes', EmpresasPorAprobar)} />
                <Route path="admin/uso" element={pantalla('/app/admin/uso', UsoPlataforma)} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ProveedorAvisos>
    </ProveedorSesion>
  )
}
