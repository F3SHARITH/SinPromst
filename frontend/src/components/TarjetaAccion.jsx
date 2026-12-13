// =====================================================================
// TarjetaAccion.jsx · Una acción del día (rediseño de la tarjeta de Kevin)
// ---------------------------------------------------------------------
// Muestra: ícono por tipo, prioridad, título, el porqué, la plata en juego
// y el mensaje de WhatsApp listo. Botones: copiar el mensaje y marcar hecha.
// Al marcarla, el check se dibuja y la tarjeta se va al final de la lista
// (esa animación la hace la pantalla con View Transitions).
// =====================================================================

import { IconCheck, IconCopy, IconLoader2 } from '@tabler/icons-react'
import { ESTILO_POR_TIPO } from '../paginas/publico/iconos'
import { formatearPesos } from '../formato'
import { useAviso } from '../diseno/Avisos'

export default function TarjetaAccion({ accion, marcando, onMarcar }) {
  const avisar = useAviso()
  const { icono: Icono, tono } = ESTILO_POR_TIPO[accion.tipo] ?? ESTILO_POR_TIPO.producto_quieto

  // Copiar el mensaje (código de Kevin, ahora con aviso flotante)
  async function copiarMensaje() {
    try {
      await navigator.clipboard.writeText(accion.mensaje)
      avisar('Mensaje copiado. Pégalo en WhatsApp.')
    } catch {
      avisar('No se pudo copiar. Selecciona el texto y cópialo a mano.')
    }
  }

  return (
    <article className={`accion${accion.hecha ? ' accion--hecha' : ''}`} style={{ viewTransitionName: `accion-${accion.id}` }}>
      <header className="accion__cabeza">
        <span className={`accion__icono tono-${tono}`}>
          {accion.hecha ? (
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path className="check-dibujado" d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : <Icono size={20} stroke={1.75} aria-hidden="true" />}
        </span>
        <div className="accion__titulos">
          <p className="accion__prioridad">{accion.hecha ? 'Hecha' : `Prioridad ${accion.prioridad}`}</p>
          <h3>{accion.titulo}</h3>
        </div>
        <p className="accion__plata">
          {formatearPesos(accion.plata_en_juego)}
          <span>en juego</span>
        </p>
      </header>

      <p className="accion__detalle">{accion.detalle}</p>

      <div className="accion__mensaje">
        <p>{accion.mensaje}</p>
      </div>

      <footer className="accion__botones">
        <button className="boton" type="button" onClick={copiarMensaje}>
          <IconCopy size={18} stroke={1.75} aria-hidden="true" /> {accion.boton?.texto ?? 'Copiar mensaje'}
        </button>
        <button className={`boton${accion.hecha ? ' boton--hecha' : ' boton--principal'}`} type="button"
          onClick={() => onMarcar(accion.id)} disabled={accion.hecha || marcando}>
          {marcando ? <IconLoader2 className="girando" size={18} stroke={1.75} aria-hidden="true" /> : <IconCheck size={18} stroke={1.75} aria-hidden="true" />}
          {marcando ? 'Guardando…' : accion.hecha ? 'Hecha' : 'Marcar como hecha'}
        </button>
      </footer>
    </article>
  )
}
