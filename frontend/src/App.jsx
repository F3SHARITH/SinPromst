// =====================================================================
// App.jsx · Las rutas (pantallas) de VendeMás
// ---------------------------------------------------------------------
//   /             inicio público animado (con el formulario "Quiero VendeMás")
//   /entrar       login con cuenta o con las cuentas demo
//   /app/...      la app, solo con sesión. Algunas pantallas, solo administrador.
// =====================================================================

import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ProveedorSesion } from './sesion/SesionContexto'
import { ProveedorAvisos } from './diseno/Avisos'
import { RequiereSesion, SoloAdmin } from './diseno/Rutas'
import Layout from './diseno/Layout'
import Entrar from './paginas/Entrar'
import InicioPublico from './paginas/publico/InicioPublico'
import AccionesHoy from './paginas/AccionesHoy'
import Adn from './paginas/Adn'
import Equipo from './paginas/Equipo'
import Inicio from './paginas/Inicio'
import SubirVentas from './paginas/SubirVentas'
import Clientes from './paginas/Clientes'
import MiNegocio from './paginas/MiNegocio'
import Asistente from './paginas/asistente/Asistente'

export default function App() {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>
      <BrowserRouter>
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
      </BrowserRouter>
      </ProveedorAvisos>
    </ProveedorSesion>
  )
}
