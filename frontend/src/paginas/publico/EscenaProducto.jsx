// =====================================================================
// EscenaProducto.jsx · La "película" del hero: el producto funcionando
// ---------------------------------------------------------------------
// Corre UNA vez al cargar (y otra si tocan "Ver de nuevo"):
//   1. las tarjetas de acciones entran una tras otra
//   2. la segunda se marca como hecha (el check se dibuja)
//   3. aparece un celular y el asistente responde un WhatsApp
// Todo con clases CSS que se activan por tiempos: nada pesado.
// =====================================================================

import { useEffect, useState } from 'react'
import { IconBolt, IconBrandWhatsapp, IconCheck, IconRefresh } from '@tabler/icons-react'
import { ESTILO_POR_TIPO, pesos } from './iconos'

// Pasos de la película y en qué milisegundo ocurre cada uno
const LINEA_DE_TIEMPO = [
  { paso: 1, ms: 350 },   // tarjetas
  { paso: 2, ms: 1500 },  // check en la tarjeta 2
  { paso: 3, ms: 1900 },  // aparece el celular y pregunta el cliente
  { paso: 4, ms: 2500 },  // "escribiendo…"
  { paso: 5, ms: 3600 },  // responde el asistente
]

export default function EscenaProducto({ acciones }) {
  const [paso, setPaso] = useState(0)
  const [vuelta, setVuelta] = useState(0) // cambia para repetir la película

  useEffect(() => {
    setPaso(0)
    const relojes = LINEA_DE_TIEMPO.map(({ paso: numero, ms }) => setTimeout(() => setPaso(numero), ms))
    return () => relojes.forEach(clearTimeout)
  }, [vuelta])

  return (
    <div className="escena" aria-label="Ejemplo animado de VendeMás funcionando" role="img">
      <ul className="escena__tarjetas">
        {acciones.slice(0, 4).map((accion, indice) => {
          const { icono: Icono, tono } = ESTILO_POR_TIPO[accion.tipo] ?? ESTILO_POR_TIPO.producto_quieto
          const hecha = indice === 1 && paso >= 2
          return (
            <li key={accion.id ?? indice}
              className={`escena__tarjeta${paso >= 1 ? ' entra' : ''}${hecha ? ' hecha' : ''}`}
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

      <div className={`escena__celular${paso >= 3 ? ' entra' : ''}`}>
        <div className="escena__celular-barra">
          <IconBrandWhatsapp size={16} stroke={1.75} aria-hidden="true" /> Asistente de tu negocio
        </div>
        <div className="escena__chat">
          <p className={`burbuja burbuja--cliente${paso >= 3 ? ' entra' : ''}`}>¿Hacen domicilio? 🛵</p>
          {paso === 4 && <p className="burbuja burbuja--cliente escribiendo"><span /><span /><span /></p>}
          <p className={`burbuja burbuja--negocio${paso >= 5 ? ' entra' : ''}`}>¡Sí! Te lo llevamos hoy. ¿Qué necesitas?</p>
          <p className={`escena__etiqueta${paso >= 5 ? ' entra' : ''}`}>
            <IconBolt size={13} stroke={2} aria-hidden="true" /> Respondió solo
          </p>
        </div>
      </div>

      <button className="escena__repetir" type="button" onClick={() => setVuelta((v) => v + 1)}>
        <IconRefresh size={14} stroke={1.75} aria-hidden="true" /> Ver de nuevo
      </button>
      {paso >= 2 && <span className="sr-only"><IconCheck /> Acción marcada como hecha</span>}
    </div>
  )
}
