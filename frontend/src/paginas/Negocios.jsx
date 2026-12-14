// =====================================================================
// Negocios.jsx · Pantalla del EQUIPO VENDEMÁS (rol plataforma)
// ---------------------------------------------------------------------
// 1. Solicitudes que llegaron desde "Solicitar acceso" del inicio público.
//    Las que cumplen los requisitos (correo real, celular, ciudad y dirección) se aprueban SOLAS;
//    aquí quedan las que necesitan revisión, con el motivo.
// 2. Aprobar: crea el negocio (vacío) y a su administrador en Cognito;
//    al dueño le llega un correo con su clave temporal
// 3. Rechazar
// 4. Los negocios que ya usan VendeMás
// Arriba, un resumen para el día del Admin: negocios activos, solicitudes y PQR por atender.
// El equipo VendeMás NO ve las ventas de ningún negocio: solo los da de alta.
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconBuildingStore, IconCheck, IconInbox, IconX } from '@tabler/icons-react'
import { aprobarSolicitud, obtenerNegociosPlataforma, obtenerResumenPqr, obtenerSolicitudes, rechazarSolicitud } from '../api'
import { useAviso } from '../diseno/Avisos'

const NOMBRE_TIPO = { tienda: 'Tienda de barrio', minimercado: 'Minimercado', cadena: 'Cadena', otro: 'Otro' }
const ESTADO = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' }
const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

export default function Negocios() {
  const avisar = useAviso()
  const [solicitudes, setSolicitudes] = useState(null)
  const [negocios, setNegocios] = useState(null)
  const [pqr, setPqr] = useState(null) // contadores de PQR
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState('')

  function cargar() {
    obtenerSolicitudes().then((d) => setSolicitudes(d.solicitudes)).catch((e) => setError(e.message))
    obtenerNegociosPlataforma().then((d) => setNegocios(d.negocios)).catch((e) => setError(e.message))
    obtenerResumenPqr().then(setPqr).catch(() => setPqr(null))
  }
  useEffect(cargar, [])

  async function revisar(solicitud, aprobar) {
    const pregunta = aprobar
      ? `¿Aprobar a "${solicitud.negocio}"? Se creará el negocio y a ${solicitud.correo} le llegará su clave temporal.`
      : `¿Rechazar la solicitud de "${solicitud.negocio}"?`
    if (!window.confirm(pregunta)) return
    setOcupado(solicitud.id)
    try {
      const respuesta = aprobar ? await aprobarSolicitud(solicitud.id) : await rechazarSolicitud(solicitud.id)
      avisar(aprobar ? respuesta.aviso : 'Solicitud rechazada')
      cargar()
    } catch (e) {
      avisar(e.message)
    } finally {
      setOcupado('')
    }
  }

  const pendientes = (solicitudes ?? []).filter((s) => s.estado === 'pendiente')
  const revisadas = (solicitudes ?? []).filter((s) => s.estado !== 'pendiente')
  const fila = { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '14px 0', borderBottom: '1px solid var(--borde)', flexWrap: 'wrap' }

  return (
    <>
      <h1 className="pagina__titulo">Negocios</h1>
      <p className="pagina__bajada">Los negocios que cumplen los requisitos entran solos. Aquí revisas los demás. Cada negocio empieza vacío y ve solo sus datos.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 0. Resumen del día: lo que hay que atender */}
      <section className="resumen-admin" aria-label="Resumen">
        <div className="tarjeta"><span>Negocios activos</span><strong>{negocios ? negocios.filter((n) => n.estado === 'activo').length : '—'}</strong></div>
        <div className="tarjeta"><span>Solicitudes pendientes</span><strong>{solicitudes ? pendientes.length : '—'}</strong></div>
        <Link className="tarjeta resumen-admin__enlace" to="/app/pqr-admin"><span>PQR por atender</span><strong>{pqr ? pqr.por_atender : '—'}</strong></Link>
        <Link className={`tarjeta resumen-admin__enlace${pqr?.vencidas ? ' resumen-admin--alerta' : ''}`} to="/app/pqr-admin">
          <span>PQR vencidas</span><strong>{pqr ? pqr.vencidas : '—'}</strong>
        </Link>
      </section>

      {/* 1 a 3. Solicitudes pendientes */}
      <h2 className="tablero-subtitulo">Solicitudes pendientes {solicitudes && `(${pendientes.length})`}</h2>
      {!solicitudes && !error && <div className="esqueleto" style={{ height: 120, borderRadius: 12 }} />}
      {solicitudes && !pendientes.length && (
        <section className="tarjeta vacio">
          <IconInbox size={32} stroke={1.5} aria-hidden="true" />
          <h2>No hay solicitudes pendientes</h2>
          <p>Cuando un negocio llene "Solicitar acceso" en el inicio, aparecerá aquí.</p>
        </section>
      )}
      {pendientes.length > 0 && (
        <ul className="tarjeta escalonado" style={{ listStyle: 'none', margin: 0, display: 'grid' }}>
          {pendientes.map((s) => (
            <li key={s.id} style={fila}>
              <span>
                <strong style={{ fontWeight: 600 }}>{s.negocio}</strong> · {NOMBRE_TIPO[s.tipo] ?? s.tipo} · {s.sedes} {Number(s.sedes) === 1 ? 'sede' : 'sedes'}
                <br /><span style={{ color: 'var(--tinta-suave)', fontSize: 'var(--texto-sm)' }}>{s.nombre} · {s.correo}{s.celular ? ` · ${s.celular}` : ''} · {fecha(s.recibidaEn)}</span>
                {s.ciudad && <><br /><span style={{ color: 'var(--tinta-suave)', fontSize: 'var(--texto-sm)' }}>{s.ciudad} · {s.direccion}</span></>}
                {s.motivo_revision && <><br /><span className="tono-rojo" style={{ fontSize: 'var(--texto-sm)' }}>No entró sola: {s.motivo_revision}</span></>}
                {s.mensaje && <><br /><span style={{ fontSize: 'var(--texto-sm)' }}>"{s.mensaje}"</span></>}
              </span>
              <span style={{ display: 'flex', gap: 8 }}>
                <button className="boton boton--fantasma" type="button" disabled={Boolean(ocupado)} onClick={() => revisar(s, false)}>
                  <IconX size={16} stroke={1.75} aria-hidden="true" /> Rechazar
                </button>
                <button className="boton boton--principal" type="button" disabled={Boolean(ocupado)} onClick={() => revisar(s, true)}>
                  <IconCheck size={16} stroke={1.75} aria-hidden="true" /> {ocupado === s.id ? 'Creando…' : 'Aprobar'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* 4. Negocios activos */}
      <h2 className="tablero-subtitulo" style={{ marginTop: 32 }}>Negocios que usan VendeMás {negocios && `(${negocios.length})`}</h2>
      {negocios && !negocios.length && <p className="campo__ayuda">Aún no hay negocios aprobados.</p>}
      {negocios?.length > 0 && (
        <section className="tarjeta tabla-contenedor">
          <table className="tabla">
            <thead><tr><th>Negocio</th><th>Tipo</th><th>Ciudad</th><th>Sedes</th><th>Estado</th><th>Desde</th></tr></thead>
            <tbody>
              {negocios.map((n) => (
                <tr key={n.negocio_id}>
                  <td><IconBuildingStore size={16} stroke={1.75} aria-hidden="true" style={{ verticalAlign: '-3px' }} /> {n.nombre}</td>
                  <td>{NOMBRE_TIPO[n.tipo] ?? n.tipo}</td>
                  <td>{n.ciudad || '—'}</td>
                  <td>{n.sedes}</td>
                  <td>{n.estado === 'activo' ? 'Activo' : n.estado}</td>
                  <td>{fecha(n.creadoEn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {revisadas.length > 0 && (
        <details style={{ marginTop: 24 }}>
          <summary className="campo__ayuda" style={{ cursor: 'pointer' }}>Solicitudes ya revisadas ({revisadas.length})</summary>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {revisadas.map((s) => <li key={s.id} style={fila}><span>{s.negocio} · {s.correo}</span><span>{ESTADO[s.estado] ?? s.estado}{s.aprobada_por === 'automatico' ? ' (automática)' : ''}</span></li>)}
          </ul>
        </details>
      )}
    </>
  )
}
