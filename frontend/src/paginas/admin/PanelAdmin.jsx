// =====================================================================
// PanelAdmin.jsx · Panel de control del Admin VendeMás (rol plataforma)
// ---------------------------------------------------------------------
// Lo que el Admin necesita ver al entrar, en este orden:
//   1. Lo que hay que atender: solicitudes por revisar y PQR por responder (con acceso directo)
//   2. Cómo va la plataforma: negocios activos, registros de la semana (automáticos y manuales)
//   3. La salud en AWS: estado de las alarmas de CloudWatch y gasto del mes vs. el presupuesto
//   4. Los últimos negocios que entraron
// Todo sale de la API (GET /plataforma/resumen, /pqr/resumen y /plataforma/negocios): nada inventado.
// El Admin NO ve ventas de ningún negocio.
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconAlertTriangle, IconArrowRight, IconBuildingStore, IconCircleCheck, IconExternalLink, IconInbox, IconMessageReport } from '@tabler/icons-react'
import { obtenerNegociosPlataforma, obtenerResumenPlataforma, obtenerResumenPqr } from '../../api'
import { useContador } from '../../hooks/animaciones'
import './admin.css'

const TABLERO_CLOUDWATCH = 'https://us-east-2.console.aws.amazon.com/cloudwatch/home?region=us-east-2#dashboards/dashboard/VendeMas'
const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : '')
const dolares = (n) => `US$ ${Number(n ?? 0).toFixed(2)}`

// Una cifra del panel: etiqueta, número (cuenta hasta su valor, como una caja) y a dónde lleva
function Cifra({ etiqueta, valor, detalle, a, alerta }) {
  const contado = useContador(valor ?? 0, valor != null, 700)
  const contenido = (
    <>
      <span className="cifra__etiqueta">{etiqueta}</span>
      <strong className="cifra__valor">{valor == null ? '—' : contado}</strong>
      {detalle && <span className="cifra__detalle">{detalle}</span>}
    </>
  )
  const clase = `cifra${alerta ? ' cifra--alerta' : ''}`
  return a ? <Link className={`${clase} cifra--enlace`} to={a}>{contenido}</Link> : <div className={clase}>{contenido}</div>
}

export default function PanelAdmin() {
  const [resumen, setResumen] = useState(null)
  const [pqr, setPqr] = useState(null)
  const [negocios, setNegocios] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    obtenerResumenPlataforma().then(setResumen).catch((e) => setError(e.message))
    obtenerResumenPqr().then(setPqr).catch(() => setPqr(null))
    obtenerNegociosPlataforma().then((d) => setNegocios(d.negocios)).catch(() => setNegocios([]))
  }, [])

  const pendientes = (resumen?.solicitudes_pendientes ?? 0) + (pqr?.por_atender ?? 0)
  const gasto = resumen?.gasto
  const porcentajeGasto = gasto?.limite ? Math.min(100, Math.round((gasto.real / gasto.limite) * 100)) : 0

  return (
    <>
      <h1 className="pagina__titulo">Panel de control</h1>
      <p className="pagina__bajada">
        {resumen ? (pendientes ? `Tienes ${pendientes} ${pendientes === 1 ? 'cosa' : 'cosas'} por atender.` : 'Todo al día: no hay nada pendiente.') : 'Cargando la plataforma…'}
      </p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 1. Lo que hay que atender */}
      <section className="panel-admin__fila escalonado" aria-label="Por atender">
        <Cifra etiqueta="Solicitudes por revisar" valor={resumen?.solicitudes_pendientes} a="/app/admin/solicitudes"
          detalle="Las que no entraron solas" alerta={resumen?.solicitudes_pendientes > 0} />
        <Cifra etiqueta="PQR por atender" valor={pqr?.por_atender} a="/app/pqr-admin"
          detalle={pqr?.vencidas ? `${pqr.vencidas} vencidas` : 'Ninguna vencida'} alerta={pqr?.vencidas > 0} />
        <Cifra etiqueta="Negocios activos" valor={resumen?.negocios.activos} a="/app/negocios"
          detalle={resumen?.negocios.suspendidos ? `${resumen.negocios.suspendidos} suspendidos` : 'Ninguno suspendido'} />
        <Cifra etiqueta="Nuevos esta semana" valor={resumen?.negocios.nuevos_7_dias}
          detalle={resumen ? `${resumen.negocios.automaticos_7_dias} entraron solos` : ''} />
      </section>

      <div className="panel-admin__grilla">
        {/* 3. Salud de la plataforma en AWS */}
        <section className="tarjeta panel-admin__salud" aria-label="Salud en AWS">
          <h2 className="tablero-subtitulo">Salud de la plataforma</h2>
          {!resumen && <div className="esqueleto" style={{ height: 120 }} />}
          {resumen && (
            <>
              <div className={`salud__estado${resumen.alarmas?.en_alarma.length ? ' salud__estado--mal' : ''}`}>
                {resumen.alarmas == null ? (
                  <span>No pudimos leer las alarmas ahora.</span>
                ) : resumen.alarmas.en_alarma.length ? (
                  <><IconAlertTriangle size={22} stroke={1.75} aria-hidden="true" /> <span><strong>{resumen.alarmas.en_alarma.length} alarma(s) sonando:</strong> {resumen.alarmas.en_alarma.join(', ')}</span></>
                ) : (
                  <><IconCircleCheck size={22} stroke={1.75} aria-hidden="true" /> <span><strong>Todo en orden.</strong> Las {resumen.alarmas.total} alarmas de CloudWatch están tranquilas.</span></>
                )}
              </div>
              <div className="salud__gasto">
                <div className="salud__gasto-cabeza">
                  <span>Gasto de AWS este mes</span>
                  <strong>{gasto ? `${dolares(gasto.real)} de ${dolares(gasto.limite)}` : '—'}</strong>
                </div>
                {gasto && (
                  <>
                    <div className="salud__barra" role="progressbar" aria-valuenow={porcentajeGasto} aria-valuemin={0} aria-valuemax={100} aria-label="Gasto del mes contra el presupuesto">
                      <i style={{ width: `${porcentajeGasto}%` }} className={porcentajeGasto >= 85 ? 'alto' : ''} />
                    </div>
                    <span className="campo__ayuda">Pronóstico del mes: {dolares(gasto.pronostico)} · Presupuesto de AWS Budgets</span>
                  </>
                )}
              </div>
              <a className="boton boton--fantasma" href={TABLERO_CLOUDWATCH} target="_blank" rel="noreferrer">
                <IconExternalLink size={16} stroke={1.75} aria-hidden="true" /> Abrir el tablero en CloudWatch
              </a>
            </>
          )}
        </section>

        {/* 4. Últimos negocios */}
        <section className="tarjeta" aria-label="Últimos negocios">
          <h2 className="tablero-subtitulo">Últimos negocios</h2>
          {!negocios && <div className="esqueleto" style={{ height: 120 }} />}
          {negocios && !negocios.length && <p className="campo__ayuda">Aún no hay negocios. Cuando alguien se registre, aparecerá aquí.</p>}
          <ul className="panel-admin__lista">
            {(negocios ?? []).slice(0, 5).map((n) => (
              <li key={n.negocio_id}>
                <IconBuildingStore size={18} stroke={1.75} aria-hidden="true" />
                <span><strong>{n.nombre}</strong><small>{n.ciudad || 'Sin ciudad'} · {fecha(n.creadoEn)}</small></span>
                <span className={`etiqueta-origen${n.origen === 'automatico' ? ' etiqueta-origen--auto' : ''}`}>{n.origen === 'automatico' ? 'Automático' : 'Manual'}</span>
              </li>
            ))}
          </ul>
          <Link className="enlace-flecha" to="/app/negocios">Ver todos los negocios <IconArrowRight size={16} stroke={1.75} aria-hidden="true" /></Link>
        </section>
      </div>

      <div className="accesos">
        <Link className="boton" to="/app/admin/solicitudes"><IconInbox size={18} stroke={1.75} aria-hidden="true" /> Solicitudes</Link>
        <Link className="boton" to="/app/pqr-admin"><IconMessageReport size={18} stroke={1.75} aria-hidden="true" /> PQR</Link>
      </div>
    </>
  )
}
