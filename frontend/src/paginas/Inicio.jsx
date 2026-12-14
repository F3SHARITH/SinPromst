// =====================================================================
// Inicio.jsx · Tablero del día (primera pantalla después del login)
// ---------------------------------------------------------------------
// 1. Saludo según la hora
// 2. Tres números: plata en juego (contador), anillo de acciones hechas
//    y cuánto responde solo el asistente
// 3. Las próximas acciones pendientes (atajo a "Acciones")
// 4. Gráfica de ventas de los últimos 30 días (SVG propio, sin librerías; solo administrador)
// 0. Negocio nuevo: arriba aparece la GUÍA DE PRIMER USO (GET /negocio/estado)
//    con los pasos que faltan: datos del negocio, productos, clientes, ventas y equipo.
// Las consultas se piden al mismo tiempo.
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconArrowRight, IconBolt, IconBrandWhatsapp, IconCash, IconCheck, IconFileSpreadsheet, IconUsers } from '@tabler/icons-react'
import { obtenerAcciones, obtenerEstadisticasAsistente, obtenerEstadoNegocio, obtenerTurno, obtenerVentas30Dias } from '../api'
import { MEDIOS_PAGO } from './CajaTurno'
import { useSesion } from '../sesion/SesionContexto'
import { useAparecer, useContador } from '../hooks/animaciones'
import { formatearPesos } from '../formato'
import './inicio.css'

function saludo() {
  const hora = new Date().getHours()
  if (hora < 12) return 'Buenos días'
  if (hora < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

// Anillo de avance: un círculo SVG que se "dibuja" hasta el porcentaje
function Anillo({ hechas, total }) {
  const radio = 34
  const perimetro = 2 * Math.PI * radio
  const avance = total ? hechas / total : 0
  return (
    <svg className="anillo" width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${hechas} de ${total} acciones hechas`}>
      <circle cx="42" cy="42" r={radio} fill="none" stroke="var(--fondo)" strokeWidth="9" />
      <circle className="anillo__avance" cx="42" cy="42" r={radio} fill="none" stroke="var(--naranja-600)" strokeWidth="9"
        strokeLinecap="round" strokeDasharray={perimetro} strokeDashoffset={perimetro * (1 - avance)} transform="rotate(-90 42 42)" />
      <text x="42" y="47" textAnchor="middle" className="anillo__texto">{hechas}/{total}</text>
    </svg>
  )
}

// Gráfica de barras de las ventas por día. La última barra (el día más reciente) va en verde fuerte.
function GraficaVentas({ dias }) {
  const [ref, visible] = useAparecer()
  if (!dias.length) return <p className="campo__ayuda">Aún no hay ventas para mostrar.</p>
  const maximo = Math.max(...dias.map((d) => d.total))
  const totalMes = dias.reduce((suma, d) => suma + d.total, 0)
  const totalWhatsapp = dias.reduce((suma, d) => suma + d.whatsapp, 0)
  const ancho = 100 / dias.length

  return (
    <figure className="grafica-ventas" ref={ref}>
      <figcaption>
        <strong>{formatearPesos(totalMes)}</strong> vendidos en {dias.length} días ·{' '}
        {Math.round((totalWhatsapp / totalMes) * 100)} % por WhatsApp
      </figcaption>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="grafica-ventas__svg" role="img"
        aria-label={`Ventas por día de los últimos ${dias.length} días`}>
        {dias.map((d, i) => {
          const alto = (d.total / maximo) * 38
          return (
            <rect key={d.dia} x={i * ancho + ancho * 0.15} width={ancho * 0.7} y={40 - alto} height={alto} rx="0.6"
              className={`grafica-ventas__barra${i === dias.length - 1 ? ' ultima' : ''}${visible ? ' visible' : ''}`}
              style={{ transitionDelay: `${i * 18}ms` }}>
              <title>{`${d.dia}: ${formatearPesos(d.total)}`}</title>
            </rect>
          )
        })}
      </svg>
      <div className="grafica-ventas__ejes"><span>{dias[0].dia}</span><span>{dias[dias.length - 1].dia}</span></div>
    </figure>
  )
}

// Tiquete de caja: el resumen del día como lo imprime la caja registradora de la tienda.
// Es el "motivo propio" del negocio (no una tarjeta genérica). Se "imprime" de arriba abajo una vez.
function Tiquete({ acciones, total, negocio }) {
  const hoy = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <figure className="tiquete" aria-label={`Resumen del día: ${formatearPesos(total)} en juego`}>
      <figcaption className="tiquete__cabeza">
        <strong>{negocio || 'Tu negocio'}</strong>
        <span>{hoy}</span>
        <span>Lo que puedes ganar hoy</span>
      </figcaption>
      <ul className="tiquete__lineas">
        {acciones.map((accion) => (
          <li key={accion.id} className={accion.hecha ? 'hecha' : ''}>
            <span className="tiquete__concepto">{accion.hecha ? '✓ ' : ''}{accion.titulo}</span>
            <span className="tiquete__valor">{formatearPesos(accion.plata_en_juego)}</span>
          </li>
        ))}
      </ul>
      <p className="tiquete__total"><span>TOTAL EN JUEGO</span><span>{formatearPesos(total)}</span></p>
      <p className="tiquete__pie">Gracias por vender más · VendeMás</p>
    </figure>
  )
}

// 0. Guía de primer uso: los 5 pasos y cuántos días de ventas faltan para que salgan las acciones
function GuiaPrimerUso({ estado, esAdministrador }) {
  const porcentaje = Math.round((estado.completos / estado.pasos.length) * 100)
  const faltanDias = Math.max(0, estado.dias_necesarios - estado.dias_con_ventas)
  // El colaborador solo puede hacer el paso de las ventas (Caja)
  const pasos = esAdministrador ? estado.pasos : estado.pasos.filter((p) => p.id === 'ventas')
  return (
    <section className="tarjeta guia entrada" aria-label="Primeros pasos">
      <div>
        <h2 className="tablero-subtitulo" style={{ margin: 0 }}>Primeros pasos · {estado.completos} de {estado.pasos.length}</h2>
        <p className="campo__ayuda" style={{ margin: '4px 0 0' }}>
          {faltanDias > 0
            ? `Tus acciones del día salen con ${estado.dias_necesarios} días de ventas. Llevas ${estado.dias_con_ventas}: te faltan ${faltanDias}. Mientras tanto ya puedes vender en la Caja y usar el asistente.`
            : 'Ya tienes suficientes ventas: tus acciones se calculan con tus datos.'}
        </p>
      </div>
      <div className="guia__barra" role="progressbar" aria-valuenow={porcentaje} aria-valuemin="0" aria-valuemax="100" aria-label="Avance de los primeros pasos">
        <span style={{ width: `${porcentaje}%` }} />
      </div>
      <ol className="guia__pasos">
        {pasos.map((paso, i) => (
          <li key={paso.id} className={paso.hecho ? 'hecho' : ''}>
            <Link to={paso.ruta}>
              <span className="guia__numero" aria-hidden="true">{paso.hecho ? <IconCheck size={16} stroke={2.5} /> : i + 1}</span>
              <span className="guia__texto">{paso.titulo}</span>
              <span className="guia__detalle">{paso.hecho ? (paso.cantidad != null ? `${paso.cantidad.toLocaleString('es-CO')} listos` : 'Listo') : 'Hacer ahora →'}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

// "Caja de hoy": si la caja está abierta, cuánto se ha vendido y cuánto efectivo debería haber.
// Si está cerrada, invita a abrirla. Datos reales del turno (GET /caja/turno), nada inventado.
function CajaDeHoy() {
  const [turno, setTurno] = useState(undefined) // undefined = cargando · null = cerrada
  useEffect(() => { obtenerTurno().then((d) => setTurno(d.turno)).catch(() => setTurno(null)) }, [])
  if (turno === undefined) return <section className="tarjeta"><div className="esqueleto" style={{ height: 120 }} /></section>

  if (!turno) {
    return (
      <section className="tarjeta vacio">
        <IconCash size={36} stroke={1.5} aria-hidden="true" />
        <h2>La caja está cerrada</h2>
        <p>Ábrela con la base en efectivo para empezar a vender. Al cerrar, VendeMás te dice si cuadró.</p>
        <Link className="boton boton--principal" to="/app/caja">Abrir la caja</Link>
      </section>
    )
  }
  const hora = new Date(turno.abierto_en).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  const conVentas = MEDIOS_PAGO.filter((m) => turno.ventas[m.valor] > 0)
  return (
    <section className="tarjeta caja-hoy">
      <h2 className="tablero-subtitulo"><span className="punto-verde" aria-hidden="true" /> Caja abierta desde las {hora}</h2>
      <dl className="caja-hoy__datos">
        <div><dt>Vendido ({turno.cantidad_ventas})</dt><dd>{formatearPesos(turno.total_ventas)}</dd></div>
        <div><dt>Efectivo en caja</dt><dd>{formatearPesos(turno.efectivo_esperado)}</dd></div>
      </dl>
      {conVentas.length > 0 && (
        <ul className="caja-hoy__medios">
          {conVentas.map((m) => <li key={m.valor}><span>{m.etiqueta}</span><span>{formatearPesos(turno.ventas[m.valor])}</span></li>)}
        </ul>
      )}
      <Link className="boton boton--principal" to="/app/caja">Ir a la Caja <IconArrowRight size={18} stroke={1.75} aria-hidden="true" /></Link>
    </section>
  )
}

export default function Inicio() {
  const { usuario, perfil, esAdministrador } = useSesion()
  const [acciones, setAcciones] = useState(null)
  const [asistente, setAsistente] = useState(null)
  const [ventas, setVentas] = useState(null)
  const [error, setError] = useState('')
  const [estado, setEstado] = useState(null)
  const negocio = perfil?.negocio_nombre ?? ''

  useEffect(() => {
    obtenerAcciones().then(setAcciones).catch((e) => setError(e.message))
    obtenerEstadisticasAsistente().then(setAsistente).catch(() => setAsistente({}))
    // Las ventas en plata del negocio solo las ve el administrador
    if (esAdministrador) obtenerVentas30Dias().then(setVentas).catch(() => setVentas({ dias: [] }))
    obtenerEstadoNegocio().then(setEstado).catch(() => {})
  }, [esAdministrador])
  const mostrarGuia = estado && !perfil?.es_demo && (estado.completos < estado.pasos.length || !estado.listo_para_acciones)

  const plata = useContador(acciones?.total_plata_en_juego ?? 0, Boolean(acciones))
  const lista = acciones?.acciones ?? []
  const hechas = lista.filter((a) => a.hecha).length
  const pendientes = lista.filter((a) => !a.hecha).sort((a, b) => a.prioridad - b.prioridad).slice(0, 3)

  return (
    <>
      <h1 className="pagina__titulo">{saludo()}, {usuario.correo.split('@')[0]}</h1>
      <p className="pagina__bajada">Esto es lo que puedes hacer hoy para vender más.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 0. Negocio nuevo: qué falta para empezar */}
      {mostrarGuia && <GuiaPrimerUso estado={estado} esAdministrador={esAdministrador} />}

      {/* 2. Los tres números del día */}
      <div className="tablero-numeros escalonado">
        <div className="tarjeta numero-grande">
          <span>Plata en juego hoy</span>
          {acciones ? <strong>{formatearPesos(plata)}</strong> : <div className="esqueleto" style={{ height: 40, width: '70%' }} />}
          <Link to="/app/acciones">Ver las acciones <IconArrowRight size={16} stroke={1.75} aria-hidden="true" /></Link>
        </div>
        <div className="tarjeta numero-anillo">
          {acciones ? <Anillo hechas={hechas} total={lista.length} /> : <div className="esqueleto" style={{ width: 84, height: 84, borderRadius: '50%' }} />}
          <div>
            <span>Acciones hechas</span>
            <p>{hechas === lista.length && lista.length ? '¡Completaste todas!' : `Te faltan ${lista.length - hechas}`}</p>
          </div>
        </div>
        <div className="tarjeta numero-grande">
          <span><IconBrandWhatsapp size={16} stroke={1.75} aria-hidden="true" /> El asistente respondió solo</span>
          <strong>{asistente?.porcentaje_solos != null ? `${asistente.porcentaje_solos} %` : '—'}</strong>
          <Link to="/app/asistente">Probar el asistente <IconArrowRight size={16} stroke={1.75} aria-hidden="true" /></Link>
        </div>
      </div>

      <div className="tablero-grilla">
        {/* 3. El tiquete del día (todas las acciones, las hechas con ✓) */}
        <section className="tiquete-contenedor">
          {acciones
            ? <Tiquete acciones={[...lista].sort((a, b) => (a.hecha - b.hecha) || (a.prioridad - b.prioridad))} total={acciones.total_plata_en_juego} negocio={negocio} />
            : <div className="esqueleto" style={{ height: 320, borderRadius: 4 }} />}
          {acciones && pendientes.length > 0 && (
            <Link className="boton boton--principal tiquete-boton" to="/app/acciones">
              Empezar por la más urgente <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
            </Link>
          )}
        </section>

        {/* 4. La caja de hoy (todos) y, para el dueño, las ventas de los últimos 30 días */}
        <div className="tablero-columna">
          <CajaDeHoy />
          {esAdministrador && (
            <section className="tarjeta">
              <h2 className="tablero-subtitulo">Tus ventas, últimos 30 días</h2>
              {ventas ? <GraficaVentas dias={ventas.dias} /> : <div className="esqueleto" style={{ height: 160 }} />}
            </section>
          )}
        </div>
      </div>

      {/* Accesos rápidos */}
      <div className="accesos">
        <Link className="boton" to="/app/caja"><IconCash size={18} stroke={1.75} aria-hidden="true" /> Caja</Link>
        <Link className="boton" to="/app/clientes"><IconUsers size={18} stroke={1.75} aria-hidden="true" /> Ver clientes</Link>
        {esAdministrador && <Link className="boton" to="/app/adn"><IconBolt size={18} stroke={1.75} aria-hidden="true" /> ADN de ventas</Link>}
        {esAdministrador && <Link className="boton" to="/app/cargar-datos"><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Cargar datos</Link>}
      </div>
    </>
  )
}
