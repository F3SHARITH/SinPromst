import { useState } from 'react'
import { formatearPesos } from '../formato'
import MensajeError from './MensajeError'

export default function TarjetaAccion({ accion, children }) {
  const [copiado, setCopiado] = useState(false)
  const [errorCopia, setErrorCopia] = useState('')

  async function copiarMensaje() {
    try {
      await navigator.clipboard.writeText(accion.mensaje)
      setCopiado(true)
      setErrorCopia('')
      window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      setErrorCopia('No se pudo copiar. Revisa los permisos del navegador.')
    }
  }

  return (
    <article className={`tarjeta-accion${accion.hecha ? ' hecha' : ''}`}>
      <div className="tarjeta-accion__titulo">
        <span className="tarjeta-accion__icono" aria-hidden="true">
          {accion.icono}
        </span>
        <div>
          <p className="tarjeta-accion__prioridad">Prioridad {accion.prioridad}</p>
          <h3>{accion.titulo}</h3>
        </div>
      </div>
      <p className="tarjeta-accion__detalle">{accion.detalle}</p>
      <p className="tarjeta-accion__plata">
        {formatearPesos(accion.plata_en_juego)}
        <span> en juego</span>
      </p>
      <div className="mensaje-whatsapp">
        <p>{accion.mensaje}</p>
      </div>
      <MensajeError mensaje={errorCopia} />
      <div className="acciones-tarjeta">
        <button className="boton boton--secundario" type="button" onClick={copiarMensaje}>
          {copiado ? '¡Copiado! ✓' : accion.boton.texto}
        </button>
        {children}
      </div>
    </article>
  )
}
