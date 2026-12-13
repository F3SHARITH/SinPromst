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
import Proximamente from './paginas/Proximamente'

export default function App() {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<InicioPublico />} />
          <Route path="/entrar" element={<Entrar />} />

          <Route path="/app" element={<RequiereSesion><Layout /></RequiereSesion>}>
            <Route index element={<Proximamente titulo="Inicio" descripcion="Tu resumen del día con la plata en juego y el avance de tus acciones." />} />
            <Route path="acciones" element={<AccionesHoy />} />
            <Route path="asistente" element={<Proximamente titulo="Asistente de WhatsApp" descripcion="Responde al instante las preguntas básicas de tus clientes." />} />
            <Route path="adn" element={<Adn />} />
            <Route path="clientes" element={<Proximamente titulo="Clientes" descripcion="Quién dejó de venir y quiénes son tus mejores clientes." />} />
            <Route path="subir-ventas" element={<SoloAdmin><Proximamente titulo="Subir ventas" descripcion="Carga el Excel o CSV de tu caja y revisa cada fila antes de guardar." /></SoloAdmin>} />
            <Route path="negocio" element={<SoloAdmin><Proximamente titulo="Mi negocio" descripcion="Nombre, sedes, horario, domicilios y formas de pago." /></SoloAdmin>} />
            <Route path="equipo" element={<SoloAdmin><Equipo /></SoloAdmin>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ProveedorAvisos>
    </ProveedorSesion>
  )
}
