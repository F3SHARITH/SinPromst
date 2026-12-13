import { useState } from 'react'
import { analizarChat, usaDatosDeEjemplo } from '../api'
import Cargando from '../components/Cargando'
import MensajeError from '../components/MensajeError'
import chatEjemplo from '../datos/analizar-chat.json'

export default function AnalizarChat() {
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [analizando, setAnalizando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  async function analizar(evento) {
    evento.preventDefault()

    if (!texto.trim()) {
      setError('Pega un chat para analizar.')
      setResultado(null)
      return
    }

    if (texto.length > 5000) {
      setError('El chat es muy largo (máx. 5.000 caracteres).')
      setResultado(null)
      return
    }

    setError('')
    setAnalizando(true)
    setResultado(null)

    try {
      setResultado(await analizarChat(texto))
    } catch (errorAnalisis) {
      setError(
        errorAnalisis instanceof Error
          ? errorAnalisis.message
          : 'No se pudo analizar el chat.',
      )
    } finally {
      setAnalizando(false)
    }
  }

  async function copiarRespuesta() {
    try {
      await navigator.clipboard.writeText(resultado.respuesta_sugerida)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      setError('No se pudo copiar. Revisa los permisos del navegador.')
    }
  }

  return (
    <section className="pantalla">
      <div className="pantalla__encabezado">
        <p className="sobretitulo">Recupera una venta</p>
        <h2>Analiza un chat</h2>
        <p className="resumen">
          Pega la conversación y descubre qué pasó y cómo responder.
        </p>
      </div>
      {usaDatosDeEjemplo() && (
        <p className="aviso-ejemplo">
          Modo de ejemplo: el resultado es una muestra y no analiza el texto ingresado.
        </p>
      )}
      <form className="formulario-chat" onSubmit={analizar}>
        <label htmlFor="chat">Conversación de WhatsApp</label>
        <textarea
          id="chat"
          rows="8"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Cliente: Hola, ¿tienen arroz?"
          aria-describedby="contador-caracteres"
          disabled={analizando}
        />
        <div className="formulario-chat__pie">
          <span id="contador-caracteres">{texto.length} / 5.000 caracteres</span>
          <button
            className="boton boton--secundario"
            type="button"
            onClick={() => {
              setTexto(chatEjemplo.peticion.texto)
              setError('')
              setResultado(null)
            }}
            disabled={analizando}
          >
            Usar chat de ejemplo
          </button>
        </div>
        <MensajeError mensaje={error} />
        <button
          className="boton boton--principal boton--ancho"
          type="submit"
          disabled={analizando}
        >
          {analizando ? 'Analizando...' : 'Analizar chat'}
        </button>
      </form>
      {analizando && <Cargando mensaje="Analizando el chat..." />}
      {resultado && (
        <article className="resultado-chat">
          <p className="sobretitulo">Resultado del análisis</p>
          <h3 className={resultado.se_vendio ? 'resultado-chat__venta' : 'resultado-chat__perdida'}>
            {resultado.se_vendio ? '¡Venta realizada!' : 'Venta perdida'}
          </h3>
          <p>{resultado.motivo}</p>
          <p className="etiqueta-objecion">
            Objeción principal: <strong>{resultado.objecion.replaceAll('_', ' ')}</strong>
          </p>
          <div className="respuesta-sugerida">
            <h4>Respuesta sugerida</h4>
            <p>{resultado.respuesta_sugerida}</p>
            <button
              className="boton boton--secundario"
              type="button"
              onClick={copiarRespuesta}
            >
              {copiado ? '¡Copiada! ✓' : 'Copiar respuesta'}
            </button>
          </div>
          <p className="consejo"><strong>Consejo:</strong> {resultado.consejo}</p>
        </article>
      )}
    </section>
  )
}
