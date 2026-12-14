// =====================================================================
// SolicitudesAdmin.jsx · Aprobación manual de negocios (Admin VendeMás)
// ---------------------------------------------------------------------
// La mayoría de negocios entran SOLOS al registrarse (correo verificado, celular,
// ciudad y dirección). Aquí quedan los que necesitan una persona:
//   1. Pendientes: con el MOTIVO por el que no entraron solos → Aprobar o Rechazar
//   2. Historial: aprobadas (automáticas o manuales) y rechazadas
// Aprobar crea el negocio vacío y une al dueño (si ya tenía cuenta, entra con ella;
// si no, Cognito le manda una clave temporal al correo).
// =====================================================================

import { useEffect, useState } from 'react'
import { IconCheck, IconInbox, IconX } from '@tabler/icons-react'
import { aprobarSolicitud, obtenerSolicitudes, rechazarSolicitud } from '../../api'
import { useAviso } from '../../diseno/Avisos'
import './admin.css'

const NOMBRE_TIPO = { tienda: 'Tienda de barrio', minimercado: 'Minimercado', cadena: 'Cadena', otro: 'Otro' }
const ESTADO = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' }
const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

// incrustado: se muestra dentro de "Empresas clientes" (pestaña Por aprobar), sin su propio título
export default function SolicitudesAdmin({ incrustado = false }) {
  const avisar = useAviso()
  const [solicitudes, setSolicitudes] = useState(null)
  const [vista, setVista] = useState('pendientes')
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState('')

  const cargar = () => obtenerSolicitudes().then((d) => setSolicitudes(d.solicitudes)).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [])

  async function revisar(solicitud, aprobar) {
    const pregunta = aprobar
      ? `¿Aprobar a "${solicitud.negocio}"? Se creará el negocio y ${solicitud.correo} podrá entrar.`
      : `¿Rechazar la solicitud de "${solicitud.negocio}"?`
    if (!window.confirm(pregunta)) return
    setOcupado(solicitud.id)
    try {
      const respuesta = aprobar ? await aprobarSolicitud(solicitud.id) : await rechazarSolicitud(solicitud.id)
      avisar(aprobar ? respuesta.aviso : 'Solicitud rechazada')
      await cargar()
    } catch (e) {
      avisar(e.message)
    } finally {
      setOcupado('')
    }
  }

  const pendientes = (solicitudes ?? []).filter((s) => s.estado === 'pendiente')
  const historial = (solicitudes ?? []).filter((s) => s.estado !== 'pendiente')
  const automaticas = historial.filter((s) => s.aprobada_por === 'automatico').length

  return (
    <>
      {!incrustado && <h1 className="pagina__titulo">Por aprobar</h1>}
      <p className="pagina__bajada">Las empresas que cumplen los requisitos entran solas. Aquí decides si entran las que no los cumplieron.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <div className="pestanas" role="tablist">
        <button type="button" role="tab" aria-selected={vista === 'pendientes'} onClick={() => setVista('pendientes')}>
          Por revisar {solicitudes && `(${pendientes.length})`}
        </button>
        <button type="button" role="tab" aria-selected={vista === 'historial'} onClick={() => setVista('historial')}>
          Historial {solicitudes && `(${historial.length})`}
        </button>
      </div>

      {!solicitudes && !error && <div className="esqueleto" style={{ height: 160, borderRadius: 12 }} />}

      {vista === 'pendientes' && solicitudes && !pendientes.length && (
        <section className="tarjeta vacio entrada">
          <IconInbox size={36} stroke={1.5} aria-hidden="true" />
          <h2>Nada por revisar</h2>
          <p>Los negocios nuevos están entrando solos. Si alguno no cumple un requisito, aparecerá aquí con el motivo.</p>
        </section>
      )}

      {vista === 'pendientes' && pendientes.length > 0 && (
        <ul className="solicitudes-lista">
          {pendientes.map((s) => (
            <li key={s.id} className="tarjeta solicitud-tarjeta entrada">
              <div className="solicitud-tarjeta__datos">
                <strong>{s.negocio}</strong>
                <span>{NOMBRE_TIPO[s.tipo] ?? s.tipo} · {s.sedes} {Number(s.sedes) === 1 ? 'sede' : 'sedes'}{s.ciudad ? ` · ${s.ciudad}` : ''}</span>
                <span className="campo__ayuda">{s.nombre} · {s.correo}{s.celular ? ` · ${s.celular}` : ''} · {fecha(s.recibidaEn)}</span>
                {s.direccion && <span className="campo__ayuda">{s.direccion}</span>}
                {s.motivo_revision && <span className="solicitud-tarjeta__motivo">No entró sola: {s.motivo_revision}</span>}
                {s.mensaje && <span className="solicitud-tarjeta__mensaje">"{s.mensaje}"</span>}
              </div>
              <div className="solicitud-tarjeta__botones">
                <button className="boton boton--fantasma" type="button" disabled={Boolean(ocupado)} onClick={() => revisar(s, false)}>
                  <IconX size={16} stroke={1.75} aria-hidden="true" /> Rechazar
                </button>
                <button className="boton boton--principal" type="button" disabled={Boolean(ocupado)} onClick={() => revisar(s, true)}>
                  <IconCheck size={16} stroke={1.75} aria-hidden="true" /> {ocupado === s.id ? 'Creando…' : 'Aprobar'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {vista === 'historial' && solicitudes && (
        <section className="tarjeta tabla-contenedor entrada">
          <p className="campo__ayuda" style={{ padding: '12px 16px 0' }}>{automaticas} de {historial.length} entraron solas, sin intervención.</p>
          <table className="tabla">
            <thead><tr><th>Negocio</th><th>Correo</th><th>Estado</th><th>Cómo</th><th>Fecha</th></tr></thead>
            <tbody>
              {historial.map((s) => (
                <tr key={s.id}>
                  <td>{s.negocio}</td>
                  <td>{s.correo}</td>
                  <td>{ESTADO[s.estado] ?? s.estado}</td>
                  <td>{s.estado === 'aprobada' ? (s.aprobada_por === 'automatico' ? 'Automática' : 'Manual') : '—'}</td>
                  <td>{fecha(s.revisadaEn ?? s.recibidaEn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!historial.length && <p className="campo__ayuda" style={{ padding: 16 }}>Todavía no hay solicitudes revisadas.</p>}
        </section>
      )}
    </>
  )
}
