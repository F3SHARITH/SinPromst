// =====================================================================
// AccionesHoy.jsx · Las 5 acciones del día (lógica de Kevin, diseño nuevo)
// ---------------------------------------------------------------------
// 1. Carga las acciones (de la caché del día: menos de 1 s)
// 2. Encabezado: plata en juego (contador) y avance de acciones hechas
// 3. Vista de tarjetas o de tabla (en el computador) con filtro por tipo
// 4. Marcar hecha: se guarda en DynamoDB y la tarjeta se va al final
//    con una animación (View Transitions, si el navegador la tiene)
// 5. Solo el administrador ve "Recalcular" (vuelve a correr Athena + IA)
// =====================================================================

import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { IconLayoutGrid, IconRefresh, IconTable } from '@tabler/icons-react'
import { marcarAccionHecha, obtenerAcciones } from '../api'
import TarjetaAccion from '../components/TarjetaAccion'
import { useAviso } from '../diseno/Avisos'
import { useSesion } from '../sesion/SesionContexto'
import { useContador } from '../hooks/animaciones'
import { ESTILO_POR_TIPO } from './publico/iconos'
import { formatearPesos } from '../formato'
import './acciones.css'

const NOMBRE_TIPO = {
  producto_se_agota: 'Se agota', cliente_perdido: 'Clientes perdidos', producto_quieto: 'Plata quieta',
  venta_cruzada: 'Venta cruzada', mejores_clientes: 'Mejores clientes',
}

// Cambia el estado con animación entre "antes" y "después" (si el navegador la soporta)
function conTransicion(cambio) {
  if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(() => flushSync(cambio))
  } else {
    cambio()
  }
}

export function EsqueletoAcciones() {
  return (
    <div className="lista-acciones">
      {[1, 2, 3].map((n) => <div key={n} className="esqueleto" style={{ height: 210, borderRadius: 16 }} />)}
    </div>
  )
}

export default function AccionesHoy() {
  const { esAdministrador } = useSesion()
  const avisar = useAviso()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [marcandoId, setMarcandoId] = useState(null)
  const [vista, setVista] = useState('tarjetas')
  const [filtro, setFiltro] = useState('todas')
  const [recalculando, setRecalculando] = useState(false)
  const [intento, setIntento] = useState(0)

  // 1. Cargar (y volver a cargar con "Intentar de nuevo")
  useEffect(() => {
    let activo = true
    setError('')
    obtenerAcciones()
      .then((respuesta) => activo && setDatos(respuesta))
      .catch((e) => activo && setError(e.message))
    return () => { activo = false }
  }, [intento])

  const total = useContador(datos?.total_plata_en_juego ?? 0, Boolean(datos))

  // 4. Marcar hecha (lógica de Kevin + animación)
  async function marcarHecha(id) {
    setMarcandoId(id)
    try {
      const actualizacion = await marcarAccionHecha(id)
      conTransicion(() => setDatos((actuales) => ({
        ...actuales,
        acciones: actuales.acciones.map((accion) => (accion.id === id ? { ...accion, ...actualizacion } : accion)),
      })))
      avisar('¡Bien! Acción marcada como hecha.')
    } catch (e) {
      avisar(e.message)
    } finally {
      setMarcandoId(null)
    }
  }

  async function recalcular() {
    setRecalculando(true)
    try {
      setDatos(await obtenerAcciones(true))
      avisar('Acciones recalculadas con los datos más recientes.')
    } catch (e) {
      avisar(e.message)
    } finally {
      setRecalculando(false)
    }
  }

  if (error && !datos) {
    return (
      <section className="tarjeta vacio">
        <h2>No pudimos traer tus acciones</h2>
        <p>{error}</p>
        <button className="boton boton--principal" type="button" onClick={() => setIntento((n) => n + 1)}>Intentar de nuevo</button>
      </section>
    )
  }

  // Orden: primero las pendientes por prioridad, al final las hechas
  const acciones = datos ? [...datos.acciones].sort((a, b) => (a.hecha - b.hecha) || (a.prioridad - b.prioridad)) : []
  const visibles = filtro === 'todas' ? acciones : acciones.filter((a) => a.tipo === filtro)
  const hechas = acciones.filter((a) => a.hecha).length

  return (
    <>
      {/* 2. Encabezado con la plata y el avance */}
      <div className="acciones-cabeza">
        <div>
          <h1 className="pagina__titulo">Acciones de hoy</h1>
          <p className="pagina__bajada">{datos ? datos.resumen : 'Buscando dónde está la plata hoy…'}</p>
        </div>
        {esAdministrador && (
          <button className="boton" type="button" onClick={recalcular} disabled={recalculando || !datos}>
            <IconRefresh className={recalculando ? 'girando' : ''} size={18} stroke={1.75} aria-hidden="true" />
            {recalculando ? 'Recalculando… (unos 10 s)' : 'Recalcular'}
          </button>
        )}
      </div>

      <div className="acciones-resumen">
        <div className="tarjeta acciones-resumen__plata">
          <span>Plata en juego hoy</span>
          <strong>{formatearPesos(total)}</strong>
        </div>
        <div className="tarjeta acciones-resumen__avance">
          <span>Acciones hechas</span>
          <strong>{hechas} de {acciones.length || 5}</strong>
          <div className="barra-avance" aria-hidden="true">
            <div style={{ transform: `scaleX(${acciones.length ? hechas / acciones.length : 0})` }} />
          </div>
        </div>
      </div>

      {/* 3. Controles: filtro por tipo y vista (la tabla solo en el computador) */}
      {datos && (
        <div className="acciones-controles">
          <div className="chips" role="group" aria-label="Filtrar por tipo">
            {/* Orden fijo por prioridad, para que los filtros no "salten" al marcar una acción */}
            {['todas', ...new Set([...datos.acciones].sort((a, b) => a.prioridad - b.prioridad).map((a) => a.tipo))].map((tipo) => (
              <button key={tipo} type="button" className={`chip${filtro === tipo ? ' chip--activo' : ''}`}
                aria-pressed={filtro === tipo} onClick={() => conTransicion(() => setFiltro(tipo))}>
                {tipo === 'todas' ? 'Todas' : NOMBRE_TIPO[tipo] ?? tipo}
              </button>
            ))}
          </div>
          <div className="selector-vista" role="group" aria-label="Cómo ver las acciones">
            <button type="button" aria-pressed={vista === 'tarjetas'} onClick={() => setVista('tarjetas')} aria-label="Ver como tarjetas"><IconLayoutGrid size={18} stroke={1.75} /></button>
            <button type="button" aria-pressed={vista === 'tabla'} onClick={() => setVista('tabla')} aria-label="Ver como tabla"><IconTable size={18} stroke={1.75} /></button>
          </div>
        </div>
      )}

      {!datos && <EsqueletoAcciones />}

      {/* Sin acciones: casi siempre es un negocio nuevo con pocas ventas todavía (nada se inventa) */}
      {datos && !datos.acciones.length && (
        <section className="tarjeta vacio entrada">
          <h2>Aún no hay acciones para hoy</h2>
          <p>Las acciones salen de los patrones de tus ventas: productos que se agotan, clientes que dejan de venir, productos quietos.
            Con unas 2 semanas de ventas registradas empiezan a aparecer.</p>
          <Link className="boton boton--principal" to="/app/caja">Registrar ventas en la Caja</Link>
        </section>
      )}

      {datos && vista === 'tarjetas' && (
        <div className="lista-acciones escalonado">
          {visibles.map((accion) => (
            <TarjetaAccion key={accion.id} accion={accion} marcando={marcandoId === accion.id} onMarcar={marcarHecha} />
          ))}
        </div>
      )}

      {datos && vista === 'tabla' && (
        <div className="tarjeta tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr><th>Acción</th><th>Tipo</th><th className="numero">En juego</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {visibles.map((accion) => {
                const { icono: Icono, tono } = ESTILO_POR_TIPO[accion.tipo] ?? ESTILO_POR_TIPO.producto_quieto
                return (
                  <tr key={accion.id}>
                    <td><span className={`mini-icono tono-${tono}`}><Icono size={16} stroke={1.75} aria-hidden="true" /></span>{accion.titulo}</td>
                    <td>{NOMBRE_TIPO[accion.tipo] ?? accion.tipo}</td>
                    <td className="numero">{formatearPesos(accion.plata_en_juego)}</td>
                    <td>
                      {accion.hecha
                        ? <span className="etiqueta-rol etiqueta-rol--colaborador">Hecha</span>
                        : <button className="boton boton--fantasma" type="button" disabled={marcandoId === accion.id} onClick={() => marcarHecha(accion.id)}>Marcar hecha</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
