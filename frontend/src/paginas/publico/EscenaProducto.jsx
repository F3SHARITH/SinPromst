// =====================================================================
// EscenaProducto.jsx · La "película" del hero: el producto funcionando
// ---------------------------------------------------------------------
// Las tarjetas entran una vez y la segunda queda marcada como hecha.
// El celular permanece visible mientras la conversación se repite.
// =====================================================================

import { useEffect, useState } from 'react'
import { IconBolt, IconBrandWhatsapp, IconCheck } from '@tabler/icons-react'
import { ESTILO_POR_TIPO, pesos } from './iconos'

const INICIO_CHAT = 1900
const LINEA_ENTRADA = [
  { paso: 1, ms: 350 },   // tarjetas
  { paso: 2, ms: 1500 },  // check en la tarjeta 2
  { paso: 3, ms: INICIO_CHAT }, // celular
]
const LINEA_CHAT = [
  { paso: 1, ms: INICIO_CHAT }, // pregunta el cliente
  { paso: 2, ms: 2500 }, // "escribiendo…"
  { paso: 3, ms: 3600 }, // responde el asistente
]
const DURACION_CICLO = LINEA_CHAT.at(-1).ms + 4000

export default function EscenaProducto({ acciones }) {
  const [pasoEntrada, setPasoEntrada] = useState(0)
  const [pasoChat, setPasoChat] = useState(0)

  useEffect(() => {
    const relojesEntrada = LINEA_ENTRADA.map(({ paso, ms }) => setTimeout(() => setPasoEntrada(paso), ms))
    let relojesChat
    let reinicio

    function iniciarChat() {
      relojesChat = LINEA_CHAT.map(({ paso, ms }) => setTimeout(() => setPasoChat(paso), ms))
      reinicio = setTimeout(() => {
        setPasoChat(0)
        iniciarChat()
      }, DURACION_CICLO)
    }

    iniciarChat()
    return () => {
      relojesEntrada.forEach(clearTimeout)
      relojesChat.forEach(clearTimeout)
      clearTimeout(reinicio)
    }
  }, [])

  return (
    <div className="escena" aria-label="Ejemplo animado de VendeMás funcionando" role="img">
      <ul className="escena__tarjetas">
        {acciones.slice(0, 4).map((accion, indice) => {
          const { icono: Icono, tono } = ESTILO_POR_TIPO[accion.tipo] ?? ESTILO_POR_TIPO.producto_quieto
          const hecha = indice === 1 && pasoEntrada >= 2
          return (
            <li key={accion.id ?? indice}
              className={`escena__tarjeta${pasoEntrada >= 1 ? ' entra' : ''}${hecha ? ' hecha' : ''}`}
              style={{ transitionDelay: `${indice * 110}ms` }}>
              <span className={`escena__icono tono-${tono}`}>
                {hecha ? (
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path className="check-dibujado" d="M3.5 9.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : <Icono size={18} stroke={1.75} aria-hidden="true" />}
              </span>
              <span className="escena__titulo">{accion.titulo}</span>
              <span className="escena__plata">{pesos(accion.plata_en_juego)}</span>
            </li>
          )
        })}
      </ul>

      <div className={`escena__celular${pasoEntrada >= 3 ? ' entra' : ''}`}>
        <div className="escena__celular-barra">
          <IconBrandWhatsapp size={16} stroke={1.75} aria-hidden="true" /> Asistente de tu negocio
        </div>
        <div className="escena__chat">
          <p className={`burbuja burbuja--cliente${pasoChat >= 1 ? ' entra' : ''}`}>¿Hacen domicilio? 🛵</p>
          {pasoChat === 2 && <p className="burbuja burbuja--cliente escribiendo"><span /><span /><span /></p>}
          <p className={`burbuja burbuja--negocio${pasoChat >= 3 ? ' entra' : ''}`}>¡Sí! Te lo llevamos hoy. ¿Qué necesitas?</p>
          <p className={`escena__etiqueta${pasoChat >= 3 ? ' entra' : ''}`}>
            <IconBolt size={13} stroke={2} aria-hidden="true" /> Respondió solo
          </p>
        </div>
      </div>

      {pasoEntrada >= 2 && <span className="sr-only"><IconCheck /> Acción marcada como hecha</span>}
    </div>
  )
}
