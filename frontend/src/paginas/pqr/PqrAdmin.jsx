// =====================================================================
// PqrAdmin.jsx · Panel de PQR del Admin VendeMás (grupo plataforma)
// ---------------------------------------------------------------------
// 1. Contadores por estado y filtro (Pendientes / Resueltas / Todas)
// 2. Cada PQR: quién la envió, de qué negocio, descripción, captura (enlace temporal)
// 3. Atender: cambiar el estado y escribir la respuesta que verá quien la envió
// Las vencidas (pasó la fecha límite sin resolver) se marcan en rojo.
// =====================================================================

import { useEffect, useState } from 'react'
import { IconExternalLink } from '@tabler/icons-react'
import { cambiarEstadoPqr, obtenerTodasPqr } from '../../api'
import { useAviso } from '../../diseno/Avisos'
import { MODULOS_PQR, TIPOS_PQR } from './FormularioPqr'
import { ESTADOS_PQR, fechaCorta } from './estados'
import './pqr.css'

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())

function AtenderPqr({ pqr, alGuardar }) {
  const [estado, setEstado] = useState(pqr.estado === 'recibida' ? 'en_revision' : pqr.estado)
  const [respuesta, setRespuesta] = useState(pqr.respuesta ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function guardar(evento) {
    evento.preventDefault()
    if (estado === 'resuelta' && respuesta.trim().length < 10) return setError('Escribe la respuesta antes de marcarla como resuelta.')
    setOcupado(true)
    setError('')
    try {
      alGuardar(await cambiarEstadoPqr(pqr.radicado, estado, respuesta))
    } catch (e) {
      setError(e.errores?.respuesta ?? e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <form className="pqr-atender" onSubmit={guardar} noValidate>
      <div className="campo"><label htmlFor={`estado-${pqr.radicado}`}>Estado</label>
        <select id={`estado-${pqr.radicado}`} value={estado} onChange={(e) => setEstado(e.target.value)}>
          {Object.entries(ESTADOS_PQR).map(([valor, e]) => <option key={valor} value={valor}>{e.etiqueta}</option>)}
        </select></div>
      <div className="campo"><label htmlFor={`respuesta-${pqr.radicado}`}>Respuesta para quien la envió</label>
        <textarea id={`respuesta-${pqr.radicado}`} rows={3} maxLength={1500} value={respuesta} onChange={(e) => setRespuesta(e.target.value)}
          placeholder="Ej: Ya lo corregimos. Gracias por avisarnos." /></div>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      <button className="boton boton--principal" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
    </form>
  )
}

export default function PqrAdmin() {
  const avisar = useAviso()
  const [todas, setTodas] = useState(null)
  const [filtro, setFiltro] = useState('pendientes')
  const [error, setError] = useState('')
  useEffect(() => { obtenerTodasPqr().then((d) => setTodas(d.pqr)).catch((e) => setError(e.message)) }, [])

  const lista = (todas ?? []).filter((p) => filtro === 'todas' || (filtro === 'resueltas' ? p.estado === 'resuelta' : p.estado !== 'resuelta'))
  const cuenta = (estado) => (todas ?? []).filter((p) => p.estado === estado).length
  const vencidas = (todas ?? []).filter((p) => p.estado !== 'resuelta' && p.fecha_limite < hoy).length

  function actualizar(nueva) {
    setTodas((actual) => actual.map((p) => (p.radicado === nueva.radicado ? { ...p, ...nueva } : p)))
    avisar(`PQR ${nueva.radicado}: ${ESTADOS_PQR[nueva.estado].etiqueta.toLowerCase()}`)
    window.dispatchEvent(new CustomEvent('vendemas:pqr-actualizada')) // el contador del menú se actualiza
  }

  return (
    <>
      <h1 className="pagina__titulo">PQR de clientes</h1>
      <p className="pagina__bajada">Peticiones, quejas, reclamos y sugerencias de las empresas clientes y de los visitantes. Plazo para responder: 15 días hábiles.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <div className="pqr-contadores">
        <div className="tarjeta"><span>Recibidas</span><strong>{cuenta('recibida')}</strong></div>
        <div className="tarjeta"><span>En revisión</span><strong>{cuenta('en_revision')}</strong></div>
        <div className="tarjeta"><span>Resueltas</span><strong>{cuenta('resuelta')}</strong></div>
        <div className={`tarjeta${vencidas ? ' pqr-vencidas' : ''}`}><span>Vencidas</span><strong>{vencidas}</strong></div>
      </div>

      <div className="pestanas" role="tablist">
        {[['pendientes', 'Pendientes'], ['resueltas', 'Resueltas'], ['todas', 'Todas']].map(([valor, etiqueta]) => (
          <button key={valor} type="button" role="tab" aria-selected={filtro === valor} onClick={() => setFiltro(valor)}>{etiqueta}</button>
        ))}
      </div>

      {!todas && !error && <div className="esqueleto" style={{ height: 200, borderRadius: 12 }} />}
      {todas && !lista.length && <p className="campo__ayuda">No hay PQR en esta lista.</p>}
      <div className="pqr-lista">
        {lista.map((p) => {
          const vencida = p.estado !== 'resuelta' && p.fecha_limite < hoy
          return (
            <article key={p.radicado} className={`pqr-tarjeta tarjeta${vencida ? ' pqr-tarjeta--vencida' : ''}`}>
              <header>
                <strong>{p.radicado}</strong>
                <span className={`pqr-estado ${ESTADOS_PQR[p.estado]?.clase}`}>{ESTADOS_PQR[p.estado]?.etiqueta}</span>
              </header>
              <p className="campo__ayuda">
                {TIPOS_PQR.find((t) => t.valor === p.tipo)?.etiqueta.split(' (')[0]} · {MODULOS_PQR.find((m) => m.valor === p.modulo)?.etiqueta} ·
                {' '}{p.negocio_nombre || 'Visitante sin cuenta'} · {p.correo} · {fechaCorta(p.creada)} ·
                <span className={vencida ? 'tono-rojo' : ''}> límite {fechaCorta(p.fecha_limite)}</span>
              </p>
              <p className="pqr-tarjeta__texto">{p.descripcion}</p>
              {p.captura_url && (
                <a className="boton boton--fantasma pqr-ver-captura" href={p.captura_url} target="_blank" rel="noreferrer">
                  <IconExternalLink size={16} stroke={1.75} aria-hidden="true" /> Ver captura (enlace de 15 min)
                </a>
              )}
              <AtenderPqr pqr={p} alGuardar={actualizar} />
            </article>
          )
        })}
      </div>
    </>
  )
}
