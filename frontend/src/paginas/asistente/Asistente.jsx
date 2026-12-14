// =====================================================================
// Asistente.jsx · Módulo "Asistente de WhatsApp"
// ---------------------------------------------------------------------
// Arriba: números del asistente (de GET /asistente/estadisticas).
// Pestañas fijas (sin moverse solas):
//   Simulador · Respuestas automáticas (solo administrador) · Cómo usarlo
// =====================================================================

import { useCallback, useEffect, useState } from 'react'
import { IconBrandTelegram } from '@tabler/icons-react'
import { obtenerEstadisticasAsistente, obtenerNegocio } from '../../api'
import { useSesion } from '../../sesion/SesionContexto'
import Simulador from './Simulador'
import RespuestasAutomaticas from './RespuestasAutomaticas'
import ComoUsarlo from './ComoUsarlo'
import Telegram from './Telegram'
import './asistente.css'

const NOMBRE_TEMA = {
  precio: 'Precios', disponibilidad: 'Si hay', horario: 'Horario', domicilio: 'Domicilio', pagos: 'Pagos',
  saludo: 'Saludos', pregunta_frecuente: 'Preguntas frecuentes', reclamo: 'Reclamos', pedido: 'Pedidos', otra: 'Otros',
}

export default function Asistente() {
  const { esAdministrador, esColaborador } = useSesion()
  const [pestana, setPestana] = useState('simulador')
  const [negocio, setNegocio] = useState(null)
  const [estadisticas, setEstadisticas] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  const cargarEstadisticas = useCallback(() => {
    obtenerEstadisticasAsistente().then(setEstadisticas).catch(() => {})
  }, [])

  useEffect(() => {
    let activo = true
    obtenerNegocio()
      .then((datos) => { if (activo) setNegocio(datos) })
      .catch((e) => { if (activo) setError(e?.estado ? e.message : 'No pudimos cargar la configuración del asistente.') })
    return () => { activo = false }
  }, [intento])

  useEffect(() => {
    cargarEstadisticas()
  }, [cargarEstadisticas])

  const actualizarBot = useCallback((telegram_bot) => {
    setNegocio((actual) => actual && actual.telegram_bot !== telegram_bot ? { ...actual, telegram_bot } : actual)
  }, [])

  const usuarioTelegram = String(negocio?.telegram_bot ?? '').trim().replace(/^@/, '')
  const enlaceBot = /^[A-Za-z0-9_]+$/.test(usuarioTelegram) ? `https://t.me/${usuarioTelegram}` : null

  const pestanas = [
    ['simulador', 'Simulador'],
    ...(esAdministrador ? [['respuestas', 'Respuestas automáticas']] : []),
    ...(esAdministrador ? [['telegram', 'Telegram y pedidos']] : []),
    ...(esColaborador ? [['pedidos-telegram', 'Pedidos de Telegram']] : []),
    ['guia', 'Cómo usarlo'],
  ]

  return (
    <>
      <div className="asistente__encabezado">
        <div>
          <h1 className="pagina__titulo">Asistente de ventas</h1>
          <p className="pagina__bajada">Responde preguntas de clientes y revisa los pedidos recibidos por tus canales conectados.</p>
        </div>
        {enlaceBot && (
          <a className="boton boton--principal" href={enlaceBot} target="_blank" rel="noreferrer">
            <IconBrandTelegram size={18} stroke={1.75} aria-hidden="true" /> Probar asistente
          </a>
        )}
        {negocio && !enlaceBot && esAdministrador && (
          <button className="boton" type="button" onClick={() => setPestana('telegram')}>Conecta tu bot en la pestaña Telegram</button>
        )}
        {negocio && !enlaceBot && esColaborador && <p className="asistente__sin-bot">Pídele al dueño que conecte el bot</p>}
      </div>

      {/* Números del asistente (últimos 7 días) */}
      <div className="numeros-asistente">
        <div className="tarjeta">
          <span>Respondió solo</span>
          <strong>{estadisticas?.porcentaje_solos != null ? `${estadisticas.porcentaje_solos} %` : '—'}</strong>
        </div>
        <div className="tarjeta">
          <span>Tiempo de respuesta</span>
          <strong>{estadisticas?.ms_promedio != null ? `${(estadisticas.ms_promedio / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} s` : '—'}</strong>
        </div>
        <div className="tarjeta">
          <span>Lo que más preguntan</span>
          <strong className="numeros-asistente__tema">{estadisticas?.temas?.[0] ? NOMBRE_TEMA[estadisticas.temas[0].intencion] ?? estadisticas.temas[0].intencion : '—'}</strong>
        </div>
      </div>
      {estadisticas?.total === 0 && <p className="campo__ayuda" style={{ marginTop: -8 }}>Aún no hay mensajes. Prueba el simulador para ver los números.</p>}

      <div className="pestanas" role="tablist" aria-label="Secciones del asistente">
        {pestanas.map(([id, etiqueta]) => (
          <button key={id} type="button" role="tab" aria-selected={pestana === id} className={`pestana${pestana === id ? ' activa' : ''}`} onClick={() => setPestana(id)}>
            {etiqueta}
          </button>
        ))}
      </div>

      {error && (
        <div className="tarjeta">
          <p className="aviso aviso--error" role="alert">{error}</p>
          <button className="boton" type="button" onClick={() => { setError(''); setIntento((n) => n + 1) }}>Reintentar carga</button>
        </div>
      )}
      {!negocio && !error && <div className="esqueleto" role="status" aria-label="Cargando asistente" style={{ height: 420, borderRadius: 16 }} />}

      {negocio && (
        <div className="entrada" role="tabpanel" aria-label="Simulador" hidden={pestana !== 'simulador'}>
          <Simulador bienvenida={negocio.bienvenida} onRespuesta={cargarEstadisticas} />
        </div>
      )}
      {negocio && pestana !== 'simulador' && (
        <div className="entrada" key={pestana} role="tabpanel">
          {pestana === 'respuestas' && esAdministrador && (
            <RespuestasAutomaticas negocio={negocio} onGuardado={(guardado) => setNegocio((actual) => ({ ...actual, ...guardado }))} />
          )}
          {pestana === 'telegram' && esAdministrador && <Telegram onBotCambiado={actualizarBot} />}
          {pestana === 'pedidos-telegram' && esColaborador && <Telegram soloLectura />}
          {pestana === 'guia' && <ComoUsarlo esAdministrador={esAdministrador} />}
        </div>
      )}
    </>
  )
}
