// =====================================================================
// Asistente.jsx · Módulo "Asistente de WhatsApp"
// ---------------------------------------------------------------------
// Arriba: números del asistente (de GET /asistente/estadisticas).
// Pestañas fijas (sin moverse solas):
//   Simulador · Respuestas automáticas (solo administrador) · Cómo usarlo
// =====================================================================

import { useCallback, useEffect, useState } from 'react'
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

  const cargarEstadisticas = useCallback(() => {
    obtenerEstadisticasAsistente().then(setEstadisticas).catch(() => {})
  }, [])

  useEffect(() => {
    obtenerNegocio().then(setNegocio).catch((e) => setError(e.message))
    cargarEstadisticas()
  }, [cargarEstadisticas])

  const pestanas = [
    ['simulador', 'Simulador'],
    ...(esAdministrador ? [['respuestas', 'Respuestas automáticas']] : []),
    ...(esAdministrador ? [['telegram', 'Telegram y pedidos']] : []),
    ...(esColaborador ? [['pedidos-telegram', 'Pedidos de Telegram']] : []),
    ['guia', 'Cómo usarlo'],
  ]

  return (
    <>
      <h1 className="pagina__titulo">Asistente de ventas</h1>
      <p className="pagina__bajada">Responde preguntas de clientes y revisa los pedidos recibidos por tus canales conectados.</p>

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

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {!negocio && !error && <div className="esqueleto" style={{ height: 420, borderRadius: 16 }} />}

      {negocio && (
        <div className="entrada" key={pestana} role="tabpanel">
          {pestana === 'simulador' && <Simulador bienvenida={negocio.bienvenida} onRespuesta={cargarEstadisticas} />}
          {pestana === 'respuestas' && esAdministrador && <RespuestasAutomaticas negocio={negocio} onGuardado={setNegocio} />}
          {pestana === 'telegram' && esAdministrador && <Telegram />}
          {pestana === 'pedidos-telegram' && esColaborador && <Telegram soloLectura />}
          {pestana === 'guia' && <ComoUsarlo esAdministrador={esAdministrador} />}
        </div>
      )}
    </>
  )
}
