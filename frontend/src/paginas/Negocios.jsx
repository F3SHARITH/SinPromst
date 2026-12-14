// =====================================================================
// Negocios.jsx · Los negocios que usan VendeMás (Admin VendeMás, rol plataforma)
// ---------------------------------------------------------------------
// 1. Buscar por nombre o ciudad y filtrar por estado
// 2. Cada negocio: ciudad, personas, cómo entró (automático o manual) y desde cuándo
// 3. Suspender: nadie de ese negocio puede usar la app (lo bloquea la API en cada
//    petición). Reactivar lo devuelve a la normalidad.
// El Admin NO ve las ventas ni los datos privados de ningún negocio.
// Pestaña "Por aprobar": las empresas que no cumplieron los requisitos, para decidir a mano.
// =====================================================================

import { useEffect, useMemo, useState } from 'react'
import { IconBuildingStore, IconPlayerPause, IconPlayerPlay, IconSearch } from '@tabler/icons-react'
import { useNavigate } from 'react-router'
import { cambiarEstadoNegocio, obtenerNegociosPlataforma } from '../api'
import SolicitudesAdmin from './admin/SolicitudesAdmin'
import { useAviso } from '../diseno/Avisos'
import './caja.css' // el buscador (caja-buscar)
import './admin/admin.css'

const NOMBRE_TIPO = { tienda: 'Tienda de barrio', minimercado: 'Minimercado', cadena: 'Cadena', otro: 'Otro' }
const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Negocios({ vistaInicial = 'empresas' }) {
  const avisar = useAviso()
  const navegar = useNavigate()
  const [vista, setVista] = useState(vistaInicial)
  // Cambiar de pestaña también cambia la dirección (así los enlaces del Panel y de los correos sirven)
  function irA(nueva) {
    setVista(nueva)
    navegar(nueva === 'por-aprobar' ? '/app/admin/solicitudes' : '/app/negocios', { replace: true })
  }
  const [negocios, setNegocios] = useState(null)
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { obtenerNegociosPlataforma().then((d) => setNegocios(d.negocios)).catch((e) => setError(e.message)) }, [])

  const visibles = useMemo(() => (negocios ?? [])
    .filter((n) => filtro === 'todos' || n.estado === filtro)
    .filter((n) => !buscar.trim() || sinTildes(`${n.nombre} ${n.ciudad}`).includes(sinTildes(buscar.trim()))), [negocios, filtro, buscar])

  // 3. Suspender o reactivar (con confirmación: afecta a todas las personas del negocio)
  async function cambiarEstado(negocio) {
    const suspender = negocio.estado !== 'suspendido'
    const pregunta = suspender
      ? `¿Suspender "${negocio.nombre}"? Sus ${negocio.personas ?? ''} personas no podrán usar VendeMás hasta que lo reactives.`
      : `¿Reactivar "${negocio.nombre}"?`
    if (!window.confirm(pregunta)) return
    setOcupado(negocio.negocio_id)
    try {
      const actualizado = await cambiarEstadoNegocio(negocio.negocio_id, suspender ? 'suspendido' : 'activo')
      setNegocios((lista) => lista.map((n) => (n.negocio_id === negocio.negocio_id ? { ...n, ...actualizado } : n)))
      avisar(suspender ? `${negocio.nombre} quedó suspendido` : `${negocio.nombre} volvió a estar activo`)
    } catch (e) {
      avisar(e.message)
    } finally {
      setOcupado('')
    }
  }

  return (
    <>
      <h1 className="pagina__titulo">Empresas clientes</h1>
      <div className="pestanas" role="tablist" aria-label="Empresas clientes">
        <button type="button" role="tab" aria-selected={vista === 'empresas'} onClick={() => irA('empresas')}>Empresas</button>
        <button type="button" role="tab" aria-selected={vista === 'por-aprobar'} onClick={() => irA('por-aprobar')}>Por aprobar</button>
      </div>
      {vista === 'por-aprobar' ? <SolicitudesAdmin incrustado /> : <>
      <p className="pagina__bajada">
        {negocios ? `${negocios.filter((n) => n.estado === 'activo').length} activas · ${negocios.filter((n) => n.estado === 'suspendido').length} suspendidas` : 'Las empresas que usan VendeMás'}
      </p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <div className="negocios-filtros">
        <label className="caja-buscar">
          <IconSearch size={18} stroke={1.75} aria-hidden="true" />
          <span className="sr-only">Buscar negocio</span>
          <input type="search" placeholder="Buscar por nombre o ciudad" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        </label>
        <div className="pestanas" role="tablist">
          {[['todos', 'Todos'], ['activo', 'Activos'], ['suspendido', 'Suspendidos']].map(([valor, etiqueta]) => (
            <button key={valor} type="button" role="tab" aria-selected={filtro === valor} onClick={() => setFiltro(valor)}>{etiqueta}</button>
          ))}
        </div>
      </div>

      {!negocios && !error && <div className="esqueleto" style={{ height: 200, borderRadius: 12 }} />}
      {negocios && !negocios.length && (
        <section className="tarjeta vacio entrada">
          <IconBuildingStore size={36} stroke={1.5} aria-hidden="true" />
          <h2>Aún no hay negocios</h2>
          <p>Cuando un negocio se registre desde la portada, aparecerá aquí.</p>
        </section>
      )}

      {visibles.length > 0 && (
        <section className="tarjeta tabla-contenedor entrada">
          <table className="tabla">
            <thead><tr><th>Negocio</th><th>Ciudad</th><th>Personas</th><th>Cómo entró</th><th>Desde</th><th>Estado</th><th><span className="sr-only">Acción</span></th></tr></thead>
            <tbody>
              {visibles.map((n) => (
                <tr key={n.negocio_id} className={n.estado === 'suspendido' ? 'fila-suspendida' : ''}>
                  <td><strong>{n.nombre}</strong><br /><span className="campo__ayuda">{NOMBRE_TIPO[n.tipo] ?? n.tipo} · {n.sedes} {Number(n.sedes) === 1 ? 'sede' : 'sedes'}</span></td>
                  <td>{n.ciudad || '—'}</td>
                  <td>{n.personas ?? '—'}</td>
                  <td><span className={`etiqueta-origen${n.origen === 'automatico' ? ' etiqueta-origen--auto' : ''}`}>{n.origen === 'automatico' ? 'Automático' : 'Manual'}</span></td>
                  <td>{fecha(n.creadoEn)}</td>
                  <td><span className={`estado-negocio estado-negocio--${n.estado}`}>{n.estado === 'suspendido' ? 'Suspendido' : 'Activo'}</span></td>
                  <td>
                    <button className="boton boton--fantasma" type="button" disabled={ocupado === n.negocio_id} onClick={() => cambiarEstado(n)}>
                      {n.estado === 'suspendido'
                        ? <><IconPlayerPlay size={16} stroke={1.75} aria-hidden="true" /> Reactivar</>
                        : <><IconPlayerPause size={16} stroke={1.75} aria-hidden="true" /> Suspender</>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {negocios?.length > 0 && !visibles.length && <p className="campo__ayuda">Ningún negocio coincide con la búsqueda.</p>}
      </>}
    </>
  )
}
