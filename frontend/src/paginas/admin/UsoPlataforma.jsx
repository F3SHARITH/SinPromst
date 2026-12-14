// =====================================================================
// UsoPlataforma.jsx · "Uso de la plataforma" (Admin VendeMás)
// ---------------------------------------------------------------------
// Para llevar el CONTROL de qué servicios usa cada empresa cliente:
//   1. Totales: cuántas empresas usan la Caja, el Asistente (Telegram), las Acciones y el ADN
//   2. Una fila por empresa con SOLO conteos (turnos, ventas, personas, preguntas, pedidos)
// Nunca muestra montos, clientes, productos ni quién vendió: eso es privado de cada empresa.
// =====================================================================

import { useEffect, useMemo, useState } from 'react'
import { IconBolt, IconBrandTelegram, IconCash, IconChartDots, IconSearch } from '@tabler/icons-react'
import { obtenerUsoPlataforma } from '../../api'
import '../caja.css' // el buscador (caja-buscar)
import './admin.css'

const fechaCorta = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : 'Nunca')
const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Una cifra de la cabecera: cuántas empresas usan un servicio
function Servicio({ icono: Icono, titulo, valor, total, detalle }) {
  return (
    <article className="cifra tarjeta">
      <span className="cifra__etiqueta"><Icono size={16} stroke={1.75} aria-hidden="true" /> {titulo}</span>
      <span className="cifra__valor">{valor ?? '—'}{total !== undefined && <small className="uso__de"> de {total ?? '—'}</small>}</span>
      <span className="cifra__detalle">{detalle}</span>
    </article>
  )
}

// Punto de color + texto: nunca se comunica solo con color
function Estado({ activo, si, no }) {
  return <span className={`uso__estado ${activo ? 'uso__estado--si' : ''}`}>{activo ? si : no}</span>
}

export default function UsoPlataforma() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [buscar, setBuscar] = useState('')

  useEffect(() => { obtenerUsoPlataforma().then(setDatos).catch((e) => setError(e.message)) }, [])

  const t = datos?.totales
  const visibles = useMemo(() => (datos?.empresas ?? [])
    .filter((e) => !buscar.trim() || sinTildes(`${e.nombre} ${e.ciudad}`).includes(sinTildes(buscar.trim()))), [datos, buscar])

  return (
    <>
      <h1 className="pagina__titulo">Uso de la plataforma</h1>
      <p className="pagina__bajada">Qué servicios usa cada empresa en los últimos 7 días. Solo conteos: los montos, clientes y productos son privados de cada empresa.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 1. Cuántas empresas usan cada servicio */}
      <section className="panel-admin__fila escalonado" aria-label="Servicios en uso">
        <Servicio icono={IconCash} titulo="Caja" valor={t?.con_caja} total={t?.empresas} detalle={t ? `${t.ventas_7d} ventas registradas` : 'Cargando…'} />
        <Servicio icono={IconBrandTelegram} titulo="Asistente" valor={t?.con_telegram} total={t?.empresas} detalle={t ? `con Telegram · ${t.con_asistente} lo usaron` : 'Cargando…'} />
        <Servicio icono={IconBolt} titulo="Acciones" valor={t?.acciones_48h} detalle="acciones hechas en 48 h" />
        <Servicio icono={IconChartDots} titulo="ADN de ventas" valor={t?.con_adn} total={t?.empresas} detalle="empresas con su ADN calculado" />
      </section>

      {/* 2. Detalle por empresa */}
      <label className="caja-buscar" style={{ marginTop: 20 }}>
        <IconSearch size={18} stroke={1.75} aria-hidden="true" />
        <span className="sr-only">Buscar empresa</span>
        <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar empresa o ciudad" />
      </label>

      {!datos && !error && <div className="esqueleto" style={{ height: 220, borderRadius: 12, marginTop: 12 }} />}

      {visibles.length > 0 && (
        <section className="tarjeta tabla-contenedor entrada" style={{ marginTop: 12 }}>
          <table className="tabla uso__tabla">
            <thead>
              <tr>
                <th>Empresa</th>
                <th>Caja (7 días)</th>
                <th>Personas en caja</th>
                <th>Acciones (48 h)</th>
                <th>Asistente (7 días)</th>
                <th>ADN</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((e) => (
                <tr key={e.negocio_id} className={e.estado === 'suspendido' ? 'fila-suspendida' : ''}>
                  <td><strong>{e.nombre}</strong><br /><span className="campo__ayuda">{e.ciudad || 'Sin ciudad'}{e.estado === 'suspendido' ? ' · Suspendida' : ''}</span></td>
                  <td>
                    <Estado activo={e.caja?.abierta} si="Abierta ahora" no="Cerrada" /><br />
                    <span className="campo__ayuda">{e.caja?.turnos_7d ?? 0} turnos · {e.caja?.ventas_7d ?? 0} ventas</span>
                  </td>
                  <td className="numero">{e.caja?.personas ?? 0}</td>
                  <td className="numero">{e.acciones_48h ?? 0}</td>
                  <td>
                    <Estado activo={e.asistente?.telegram} si="Telegram conectado" no="Sin Telegram" /><br />
                    <span className="campo__ayuda">{e.asistente?.preguntas_7d ?? 0} preguntas · {e.asistente?.respondidas_solo_7d ?? 0} solas · {e.asistente?.pedidos_7d ?? 0} pedidos</span>
                  </td>
                  <td><span className="campo__ayuda">{fechaCorta(e.adn_calculado_en)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
