// =====================================================================
// TarjetaAccion.jsx · Una recomendación con su importe y su mensaje
// ---------------------------------------------------------------------
// El mensaje de WhatsApp se puede consultar y copiar desde la tarjeta.
// =====================================================================

import { useRef } from 'react'
import { IconCheck, IconChevronDown, IconCopy, IconLoader2 } from '@tabler/icons-react'
import { ESTILO_POR_TIPO } from '../paginas/publico/iconos'
import { formatearPesos } from '../formato'
import { useAviso } from '../diseno/Avisos'

export default function TarjetaAccion({ accion, destacada, marcando, guardando, onMarcar }) {
  const avisar = useAviso()
  const mensaje = useRef(null)
  const { icono: Icono, tono } = ESTILO_POR_TIPO[accion.tipo] ?? ESTILO_POR_TIPO.producto_quieto
  const estado = accion.hecha ? ' accion--hecha' : destacada ? ' accion--destacada' : ''

  async function copiarMensaje() {
    try {
      await navigator.clipboard.writeText(accion.mensaje)
      avisar('Mensaje copiado. Pégalo en WhatsApp.')
    } catch {
      if (mensaje.current) mensaje.current.open = true
      avisar('No se pudo copiar. Selecciona el texto y cópialo a mano.')
    }
  }

  return (
    <article className={`accion${estado}`} style={{ viewTransitionName: `accion-${accion.id}` }}>
      <header className="accion__cabeza">
        <span className={`accion__icono tono-${tono}`}>
          {accion.hecha ? (
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path className="check-dibujado" d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : <Icono size={20} stroke={1.75} aria-hidden="true" />}
        </span>
        <div className="accion__titulos">
          {destacada && <p className="accion__prioridad">La más urgente</p>}
          {accion.hecha && <p className="accion__estado">Hecha</p>}
          <h3>{accion.titulo}</h3>
        </div>
      </header>

      <p className="accion__detalle">{accion.detalle}</p>
      <p className="accion__plata">
        <strong>{formatearPesos(accion.plata_en_juego)}</strong>
        <span>en juego</span>
      </p>

      <details className="accion__vista-mensaje" ref={mensaje}>
        <summary>
          <span className="accion__ver-mensaje">Ver mensaje</span>
          <span className="accion__ocultar-mensaje">Ocultar mensaje</span>
          <IconChevronDown size={18} stroke={1.75} aria-hidden="true" />
        </summary>
        <div className="accion__mensaje"><p>{accion.mensaje}</p></div>
      </details>

      <footer className="accion__botones">
        <button className={`boton${accion.hecha ? '' : ' boton--principal'}`} type="button" onClick={copiarMensaje}>
          <IconCopy size={18} stroke={1.75} aria-hidden="true" /> {accion.boton?.texto ?? 'Copiar mensaje'}
        </button>
        {!accion.hecha && (
          <button className="boton" type="button" onClick={() => onMarcar(accion.id)} disabled={guardando}>
            {marcando ? <IconLoader2 className="girando" size={18} stroke={1.75} aria-hidden="true" /> : <IconCheck size={18} stroke={1.75} aria-hidden="true" />}
            {marcando ? 'Guardando…' : 'Marcar como hecha'}
          </button>
        )}
      </footer>
    </article>
  )
}
