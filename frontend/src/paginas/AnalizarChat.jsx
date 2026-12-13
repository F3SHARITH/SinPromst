// =====================================================================
// AnalizarChat.jsx · Pega un chat y la IA dice qué pasó y cómo responder
// (lógica y validaciones de Kevin; diseño nuevo en dos columnas)
// =====================================================================

import { useState } from 'react'
import { IconBulb, IconCopy, IconMessageSearch, IconSparkles } from '@tabler/icons-react'
import { analizarChat, usaDatosDeEjemplo } from '../api'
import chatEjemplo from '../datos/analizar-chat.json'
import { useAviso } from '../diseno/Avisos'

const MAXIMO = 5000
const NOMBRE_OBJECION = {
  precio: 'Precio', domicilio: 'Domicilio', tiempo_de_respuesta: 'Tiempo de respuesta',
  no_hay_producto: 'No había el producto', otra: 'Otra', ninguna: 'Ninguna',
}

export default function AnalizarChat() {
  const avisar = useAviso()
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [analizando, setAnalizando] = useState(false)

  // 1. Validar y enviar (las mismas reglas del contrato)
  async function analizar(evento) {
    evento.preventDefault()
    if (!texto.trim()) return setError('Pega un chat para analizar.')
    if (texto.length > MAXIMO) return setError('El chat es muy largo (máx. 5.000 caracteres).')

    setError('')
    setAnalizando(true)
    setResultado(null)
    try {
      setResultado(await analizarChat(texto))
    } catch (e) {
      setError(e.message)
    } finally {
      setAnalizando(false)
    }
  }

  async function copiarRespuesta() {
    try {
      await navigator.clipboard.writeText(resultado.respuesta_sugerida)
      avisar('Respuesta copiada. Pégala en WhatsApp.')
    } catch {
      avisar('No se pudo copiar. Selecciónala y cópiala a mano.')
    }
  }

  return (
    <section className="analizar" aria-labelledby="titulo-analizar">
      <h2 id="titulo-analizar" className="analizar__titulo"><IconMessageSearch size={24} stroke={1.75} aria-hidden="true" /> Analiza un chat</h2>
      <p className="pagina__bajada">Pega una conversación y la IA te dice por qué se ganó o se perdió la venta, y qué responder.</p>
      {usaDatosDeEjemplo() && <p className="aviso aviso--info">Modo de ejemplo: el resultado es una muestra y no analiza el texto.</p>}

      <div className="analizar__grilla">
        {/* Columna 1: el formulario */}
        <form className="tarjeta analizar__formulario" onSubmit={analizar} noValidate>
          <div className="campo">
            <label htmlFor="chat">Conversación de WhatsApp</label>
            <textarea id="chat" rows="9" value={texto} disabled={analizando} placeholder="Cliente: Hola, ¿tienen arroz?"
              aria-describedby="contador-caracteres" aria-invalid={Boolean(error)}
              onChange={(e) => { setTexto(e.target.value); setError('') }} />
            <span id="contador-caracteres" className={`analizar__contador${texto.length > MAXIMO ? ' excedido' : ''}`}>
              {texto.length.toLocaleString('es-CO')} / 5.000
            </span>
            {error && <span className="campo__error" role="alert">{error}</span>}
          </div>
          <div className="analizar__botones">
            <button className="boton" type="button" disabled={analizando}
              onClick={() => { setTexto(chatEjemplo.peticion.texto); setError(''); setResultado(null) }}>
              Usar chat de ejemplo
            </button>
            <button className="boton boton--principal" type="submit" disabled={analizando}>
              <IconSparkles size={18} stroke={1.75} aria-hidden="true" /> {analizando ? 'Analizando…' : 'Analizar chat'}
            </button>
          </div>
        </form>

        {/* Columna 2: el resultado (o su espacio) */}
        <div className="analizar__resultado" aria-live="polite">
          {!resultado && !analizando && (
            <div className="tarjeta vacio">
              <IconMessageSearch size={32} stroke={1.5} aria-hidden="true" />
              <p>El resultado aparecerá aquí.</p>
            </div>
          )}
          {analizando && (
            <div className="tarjeta" style={{ display: 'grid', gap: 12 }}>
              <div className="esqueleto" style={{ height: 28, width: '50%' }} />
              <div className="esqueleto" style={{ height: 60 }} />
              <div className="esqueleto" style={{ height: 90 }} />
            </div>
          )}
          {resultado && (
            <article className="tarjeta resultado escalonado">
              <span className={`veredicto ${resultado.se_vendio ? 'veredicto--venta' : 'veredicto--perdida'}`}>
                {resultado.se_vendio ? 'Venta realizada' : 'Venta perdida'}
              </span>
              <p className="resultado__motivo">{resultado.motivo}</p>
              <p className="resultado__objecion">Objeción: <strong>{NOMBRE_OBJECION[resultado.objecion] ?? resultado.objecion}</strong></p>
              <div className="accion__mensaje">
                <p>{resultado.respuesta_sugerida}</p>
              </div>
              <button className="boton" type="button" onClick={copiarRespuesta}>
                <IconCopy size={18} stroke={1.75} aria-hidden="true" /> Copiar respuesta
              </button>
              <p className="resultado__consejo"><IconBulb size={18} stroke={1.75} aria-hidden="true" /> {resultado.consejo}</p>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}
