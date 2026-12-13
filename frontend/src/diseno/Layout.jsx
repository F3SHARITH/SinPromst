// =====================================================================
// Layout.jsx · El "marco" de la app: menú lateral, barra superior y
// barra inferior en el celular. Cada pantalla se dibuja en <Outlet />.
// =====================================================================

import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { IconDots, IconLogout, IconShieldCheck } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import { modulosPara } from './menu'

function EtiquetaRol({ rol }) {
  return (
    <span className={`etiqueta-rol${rol === 'colaborador' ? ' etiqueta-rol--colaborador' : ''}`}>
      <IconShieldCheck size={14} stroke={1.75} aria-hidden="true" />
      {rol === 'administrador' ? 'Administrador' : 'Colaborador'}
    </span>
  )
}

export default function Layout() {
  const { usuario, esAdministrador, salir } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [masAbierto, setMasAbierto] = useState(false)
  const modulos = modulosPara(esAdministrador)
  const enBarra = modulos.filter((modulo) => modulo.enBarra)
  const enMas = modulos.filter((modulo) => !modulo.enBarra)

  function cerrarSesion() {
    salir()
    navegar('/entrar', { replace: true })
  }

  return (
    <div className="app">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>

      {/* 1. Menú lateral (computador) */}
      <aside className="menu-lateral" aria-label="Menú principal">
        <NavLink className="marca" to="/app">Vende<span>Más</span></NavLink>
        {modulos.map(({ ruta, etiqueta, icono: Icono, exacta, soloAdmin }, indice) => (
          <div key={ruta}>
            {soloAdmin && !modulos[indice - 1]?.soloAdmin && <p className="menu-separador">Administración</p>}
            <NavLink className="menu-enlace" to={ruta} end={exacta} viewTransition>
              <Icono size={20} stroke={1.75} aria-hidden="true" />
              {etiqueta}
            </NavLink>
          </div>
        ))}
        <div className="menu-pie">
          <EtiquetaRol rol={usuario.rol} />
          <button className="boton boton--fantasma" type="button" onClick={cerrarSesion}>
            <IconLogout size={18} stroke={1.75} aria-hidden="true" /> Salir
          </button>
        </div>
      </aside>

      <div className="contenido-app">
        {/* 2. Barra superior */}
        <header className="barra-superior">
          <p className="barra-superior__saludo">
            Hola, <strong>{usuario.correo.split('@')[0]}</strong> · Tienda Doña Carmen
          </p>
          <EtiquetaRol rol={usuario.rol} />
        </header>

        {/* 3. La pantalla actual (la "key" hace que la animación de entrada se repita al cambiar de ruta) */}
        <main id="contenido" className="pagina entrada" key={ubicacion.pathname}>
          <Outlet />
        </main>
      </div>

      {/* 4. Barra inferior (celular) + hoja "Más" */}
      {masAbierto && (
        <nav className="hoja-mas" aria-label="Más módulos">
          {enMas.map(({ ruta, etiqueta, icono: Icono }) => (
            <NavLink key={ruta} className="menu-enlace" to={ruta} onClick={() => setMasAbierto(false)} viewTransition>
              <Icono size={20} stroke={1.75} aria-hidden="true" /> {etiqueta}
            </NavLink>
          ))}
          <button className="menu-enlace" type="button" onClick={cerrarSesion} style={{ border: 0, background: 'none' }}>
            <IconLogout size={20} stroke={1.75} aria-hidden="true" /> Salir
          </button>
        </nav>
      )}
      <nav className="barra-inferior" aria-label="Menú principal (celular)">
        {enBarra.map(({ ruta, etiqueta, icono: Icono, exacta }) => (
          <NavLink key={ruta} to={ruta} end={exacta} onClick={() => setMasAbierto(false)} viewTransition>
            <Icono size={22} stroke={1.75} aria-hidden="true" />
            {etiqueta.split(' ')[0]}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMasAbierto((abierto) => !abierto)} aria-expanded={masAbierto}>
          <IconDots size={22} stroke={1.75} aria-hidden="true" />
          Más
        </button>
      </nav>
    </div>
  )
}
