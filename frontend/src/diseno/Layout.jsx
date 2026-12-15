// =====================================================================
// Layout.jsx · El "marco" de la app: menú lateral, barra superior y
// barra inferior en el celular. Cada pantalla se dibuja en <Outlet />.
// Al abrir, pide GET /yo (negocio, rol y términos):
//   - el nombre del negocio de la barra superior sale de ahí (nada escrito a mano)
//   - si no ha aceptado los términos vigentes, muestra el modal y no deja seguir
// =====================================================================

import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { IconDots, IconLogout, IconShieldCheck } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import { modulosPara } from './menu'
import { obtenerResumenPqr, obtenerYo } from '../api'
import ModalTerminos from './ModalTerminos'
import FormularioSolicitud from '../paginas/publico/FormularioSolicitud'
import '../paginas/publico/publico.css' // estilos del formulario (solicitud__…)

// Cómo se llama cada rol en pantalla (por dentro siguen los grupos de Cognito de siempre)
const NOMBRE_ROL = { plataforma: 'Admin VendeMás', administrador: 'Dueño del negocio', colaborador: 'Empleado' }
const TITULO_GRUPO = { administracion: 'Solo el dueño', plataforma: 'Admin VendeMás', ayuda: 'Ayuda' }

function EtiquetaRol({ rol }) {
  return (
    <span className={`etiqueta-rol${rol === 'colaborador' ? ' etiqueta-rol--colaborador' : ''}`}>
      <IconShieldCheck size={14} stroke={1.75} aria-hidden="true" />
      {rol ? (NOMBRE_ROL[rol] ?? rol) : 'Sin negocio'}
    </span>
  )
}

export default function Layout() {
  const { usuario, perfil, actualizarPerfil, salir } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [masAbierto, setMasAbierto] = useState(false)
  const [errorPerfil, setErrorPerfil] = useState('')

  // Quién soy (negocio, demo, términos): una vez por sesión
  useEffect(() => {
    if (!perfil) obtenerYo().then(actualizarPerfil).catch((e) => setErrorPerfil(e.message))
  }, [perfil, actualizarPerfil])

  // Admin VendeMás: cuántas PQR están por atender (aviso en el menú). Se revisa cada 60 s
  // y cuando el panel de PQR avisa que cambió algo.
  const [pqrPorAtender, setPqrPorAtender] = useState(0)
  useEffect(() => {
    if (usuario.rol !== 'plataforma') return undefined
    const revisar = () => obtenerResumenPqr().then((r) => setPqrPorAtender(r.recibidas)).catch(() => {})
    revisar()
    const intervalo = window.setInterval(revisar, 60_000)
    window.addEventListener('vendemas:pqr-actualizada', revisar)
    return () => { window.clearInterval(intervalo); window.removeEventListener('vendemas:pqr-actualizada', revisar) }
  }, [usuario.rol])
  const contador = (ruta) => (ruta === '/app/pqr-admin' && pqrPorAtender > 0
    ? <span className="menu-contador" aria-label={`${pqrPorAtender} PQR nuevas`}>{pqrPorAtender > 99 ? '99+' : pqrPorAtender}</span>
    : null)

  // Si la API dice que faltan los términos (por ejemplo, cambió la versión), se recarga el perfil
  // y vuelve a aparecer el aviso para aceptarlos
  useEffect(() => {
    const recargar = () => obtenerYo().then(actualizarPerfil).catch(() => {})
    window.addEventListener('vendemas:terminos-pendientes', recargar)
    return () => window.removeEventListener('vendemas:terminos-pendientes', recargar)
  }, [actualizarPerfil])

  const modulos = modulosPara(usuario.rol)
  const enBarra = modulos.filter((modulo) => modulo.enBarra)
  const enMas = modulos.filter((modulo) => !modulo.enBarra)
  const sinNegocio = perfil && usuario.rol !== 'plataforma' && !perfil.negocio_id

  function cerrarSesion() {
    salir()
    navegar('/entrar', { replace: true })
  }

  return (
    <div className="app">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>

      {/* 1. Menú lateral (computador), con un título cuando cambia el grupo */}
      <aside className="menu-lateral" aria-label="Menú principal">
        <NavLink className="marca" to="/app">Vende<span>Más</span></NavLink>
        {modulos.map(({ ruta, etiqueta, icono: Icono, exacta, grupo }, indice) => (
          <div key={ruta}>
            {TITULO_GRUPO[grupo] && modulos[indice - 1]?.grupo !== grupo && <p className="menu-separador">{TITULO_GRUPO[grupo]}</p>}
            <NavLink className="menu-enlace" to={ruta} end={exacta} viewTransition>
              <Icono size={20} stroke={1.75} aria-hidden="true" />
              {etiqueta}
              {contador(ruta)}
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
            Hola, <strong>{usuario.correo.split('@')[0]}</strong>{perfil?.negocio_nombre ? ` · ${perfil.negocio_nombre}` : ''}
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {perfil?.es_demo && <span className="etiqueta-demo" title="Cuenta de prueba: tus cambios no se guardan para los demás visitantes">Modo demo</span>}
            <EtiquetaRol rol={usuario.rol} />
          </div>
        </header>

        {/* 3. La pantalla actual (la "key" hace que la animación de entrada se repita al cambiar de ruta) */}
        <main id="contenido" className="pagina entrada" key={ubicacion.pathname}>
          {errorPerfil && <p className="aviso aviso--error" role="alert">{errorPerfil}</p>}
          {sinNegocio ? (
            <section className="vacio">
              {perfil?.negocio_suspendido ? (
                <>
                  <h2>Tu negocio está suspendido</h2>
                  <p>El equipo VendeMás pausó el acceso. Si crees que es un error, escríbenos desde <Link to="/pqr">PQR</Link>.</p>
                </>
              ) : (
                <>
                  <h2>Termina de crear tu negocio</h2>
                  <p>Tu cuenta ya está lista. Completa los datos de tu negocio y entras de una vez como dueño. Si eres empleado, pídele al dueño que te invite desde Equipo.</p>
                  <div className="tarjeta layout__completar">
                    <FormularioSolicitud completar />
                  </div>
                </>
              )}
            </section>
          ) : (
            <Suspense fallback={<div className="esqueleto" style={{ height: 160, borderRadius: 16 }} />}>
              <Outlet />
            </Suspense>
          )}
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
          <div style={{ padding: '8px 12px' }}><EtiquetaRol rol={usuario.rol} /></div>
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
            {contador(ruta)}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMasAbierto((abierto) => !abierto)} aria-expanded={masAbierto}>
          <IconDots size={22} stroke={1.75} aria-hidden="true" />
          Más
        </button>
      </nav>

      {/* 5. Términos: hasta aceptarlos no se puede usar la app */}
      {perfil && !perfil.terminos.aceptada && <ModalTerminos />}
    </div>
  )
}
