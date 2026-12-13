// =====================================================================
// Simulador.jsx · Prueba el asistente como si fueras un cliente
// ---------------------------------------------------------------------
// 1. Escribes (o tocas una sugerencia) y aparece tu burbuja
// 2. Sale "escribiendo…" mientras la IA piensa
// 3. Llega la respuesta con su etiqueta:
//    verde "Respondió solo · 1,8 s"  o  naranja "Pasó a una persona"
//    (si pasa a persona, se muestra el borrador para copiar)
// =====================================================================

import { useEffect, useRef, useState } from 'react'
import { IconBolt, IconBrandWhatsapp, IconCopy, IconSend, IconUserCheck } from '@tabler/icons-react'
import { preguntarAlAsistente } from '../../api'
import { useAviso } from '../../diseno/Avisos'

const SUGERENCIAS = [
  '¿Tienen aceite de 3 litros?',
  '¿Cuánto vale la gaseosa?',
  '¿Hacen domicilio?',
  '¿Hasta qué hora abren?',
  'Me llegó el pedido incompleto',
  '¿Tienen iPhone 15?',
]

const segundos = (ms) => `${(ms / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} s`

export default function Simulador({ bienvenida, onRespuesta }) {
  const avisar = useAviso()
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [error, setError] = useState('')
  const finChat = useRef(null)

  // Bajar el chat al último mensaje
  useEffect(() => {
    finChat.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [mensajes, pensando])

  async function enviar(mensaje) {
    const limpio = mensaje.trim()
    if (!limpio) return setError('Escribe un mensaje')
    if (limpio.length > 500) return setError('Máximo 500 caracteres')
    setError('')
    setTexto('')
    setMensajes((actuales) => [...actuales, { de: 'cliente', texto: limpio, id: crypto.randomUUID() }])
    setPensando(true)
    try {
      const resultado = await preguntarAlAsistente(limpio)
      setMensajes((actuales) => [...actuales, { de: 'negocio', ...resultado, id: crypto.randomUUID() }])
      onRespuesta?.()
    } catch (e) {
      setMensajes((actuales) => [...actuales, { de: 'error', texto: e.message, id: crypto.randomUUID() }])
    } finally {
      setPensando(false)
    }
  }

  async function copiar(textoCopiar) {
    try {
      await navigator.clipboard.writeText(textoCopiar)
      avisar('Borrador copiado. Revísalo y envíalo.')
    } catch {
      avisar('No se pudo copiar. Selecciónalo y cópialo a mano.')
    }
  }

  return (
    <div className="simulador">
      <div className="telefono">
        <div className="telefono__barra">
          <IconBrandWhatsapp size={18} stroke={1.75} aria-hidden="true" />
          <div><strong>Asistente de tu negocio</strong><span>Simulador · tú eres el cliente</span></div>
        </div>

        <div className="telefono__chat" aria-live="polite">
          <p className="burbuja burbuja--negocio">{bienvenida}</p>
          {mensajes.map((m) => {
            if (m.de === 'cliente') return <p key={m.id} className="burbuja burbuja--cliente entra-burbuja">{m.texto}</p>
            if (m.de === 'error') return <p key={m.id} className="aviso aviso--error entra-burbuja">{m.texto}</p>
            const sola = m.decision === 'respondio_solo'
            return (
              <div key={m.id} className="respuesta-asistente entra-burbuja">
                <p className={`burbuja burbuja--negocio${sola ? '' : ' burbuja--espera'}`}>{m.respuesta}</p>
                <p className={`etiqueta-decision ${sola ? 'etiqueta-decision--sola' : 'etiqueta-decision--persona'}`}>
                  {sola ? <IconBolt size={13} stroke={2} aria-hidden="true" /> : <IconUserCheck size={13} stroke={2} aria-hidden="true" />}
                  {sola ? `Respondió solo · ${segundos(m.ms)}` : 'Pasó a una persona'}
                </p>
                {!sola && m.borrador && (
                  <div className="borrador">
                    <span>Borrador para que lo revises{m.motivo ? ` · ${m.motivo}` : ''}</span>
                    <p>{m.borrador}</p>
                    <button className="boton boton--fantasma" type="button" onClick={() => copiar(m.borrador)}>
                      <IconCopy size={16} stroke={1.75} aria-hidden="true" /> Copiar borrador
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {pensando && <p className="burbuja burbuja--negocio escribiendo" aria-label="El asistente está escribiendo"><span /><span /><span /></p>}
          <div ref={finChat} />
        </div>

        <form className="telefono__entrada" onSubmit={(e) => { e.preventDefault(); enviar(texto) }}>
          <label className="sr-only" htmlFor="mensaje-cliente">Mensaje del cliente</label>
          <input id="mensaje-cliente" value={texto} maxLength={500} disabled={pensando} placeholder="Escribe como si fueras el cliente"
            onChange={(e) => { setTexto(e.target.value); setError('') }} />
          <button className="boton boton--principal" type="submit" disabled={pensando} aria-label="Enviar mensaje">
            <IconSend size={18} stroke={1.75} aria-hidden="true" />
          </button>
        </form>
        {error && <p className="campo__error simulador__error">{error}</p>}
      </div>

      <div className="simulador__sugerencias">
        <p>Toca una pregunta de ejemplo:</p>
        <div className="chips">
          {SUGERENCIAS.map((s) => (
            <button key={s} type="button" className="chip" disabled={pensando} onClick={() => enviar(s)}>{s}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
