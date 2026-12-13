// =====================================================================
// ComoUsarlo.jsx · Guía del asistente en 4 pasos + qué responde solo
// ---------------------------------------------------------------------
// Pensada para el tendero: frases cortas, un paso por tarjeta.
// El paso 4 explica la conexión con WhatsApp Business (Meta) y muestra
// la URL del webhook al administrador.
// =====================================================================

import { IconBolt, IconBrandWhatsapp, IconBuildingStore, IconCopy, IconMessageChatbot, IconSettings, IconUserCheck } from '@tabler/icons-react'
import { URL_WEBHOOK } from '../../api'
import { useAviso } from '../../diseno/Avisos'

const PASOS = [
  { icono: IconBuildingStore, titulo: 'Completa los datos de tu negocio', texto: 'Horario, domicilio y formas de pago. El asistente solo responde con lo que escribas ahí y con tus precios reales.' },
  { icono: IconSettings, titulo: 'Ajusta el tono y tus preguntas frecuentes', texto: 'Elige si habla de "tú" o de "usted" y agrega respuestas para lo que más te preguntan (por ejemplo, si fían).' },
  { icono: IconMessageChatbot, titulo: 'Pruébalo en el simulador', texto: 'Escribe como si fueras un cliente. Mira qué responde solo y qué te pasa a ti.' },
  { icono: IconBrandWhatsapp, titulo: 'Conéctalo a tu WhatsApp Business', texto: 'Con una cuenta de WhatsApp Business de Meta, el asistente responde en tu número real. Te ayudamos a configurarlo.' },
]

export default function ComoUsarlo({ esAdministrador }) {
  const avisar = useAviso()

  async function copiarUrl() {
    try {
      await navigator.clipboard.writeText(URL_WEBHOOK)
      avisar('URL del webhook copiada.')
    } catch {
      avisar('No se pudo copiar. Selecciónala y cópiala a mano.')
    }
  }

  return (
    <div className="guia">
      <ol className="guia__pasos escalonado">
        {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
          <li key={titulo} className="tarjeta guia__paso">
            <span className="guia__numero">{i + 1}</span>
            <Icono size={26} stroke={1.5} aria-hidden="true" />
            <h3>{titulo}</h3>
            <p>{texto}</p>
          </li>
        ))}
      </ol>

      <div className="guia__reglas">
        <div className="tarjeta guia__regla guia__regla--sola">
          <h3><IconBolt size={20} stroke={1.75} aria-hidden="true" /> Responde solo, al instante</h3>
          <ul>
            <li>Precio de un producto que sí está en tu inventario</li>
            <li>Si hay o no hay un producto</li>
            <li>Horario, domicilio y formas de pago</li>
            <li>Tus preguntas frecuentes</li>
          </ul>
        </div>
        <div className="tarjeta guia__regla guia__regla--persona">
          <h3><IconUserCheck size={20} stroke={1.75} aria-hidden="true" /> Te pasa la conversación</h3>
          <ul>
            <li>Reclamos, devoluciones o pedidos para armar</li>
            <li>Productos que no tienes</li>
            <li>Cualquier respuesta con una cifra que no esté en tus datos</li>
            <li>Mensajes raros o que intenten engañarlo</li>
          </ul>
        </div>
      </div>

      {esAdministrador && URL_WEBHOOK && (
        <div className="tarjeta guia__meta">
          <h3>Para conectar WhatsApp Business (Meta)</h3>
          <ol>
            <li>En Meta for Developers crea una app con el producto WhatsApp y verifica tu número.</li>
            <li>En "Webhooks", pega esta URL y el token de verificación que te demos:</li>
          </ol>
          <div className="guia__url">
            <code>{URL_WEBHOOK}</code>
            <button className="boton" type="button" onClick={copiarUrl}><IconCopy size={16} stroke={1.75} aria-hidden="true" /> Copiar</button>
          </div>
          <p className="campo__ayuda">La conexión con una cuenta real de Meta todavía no está probada: hoy el asistente funciona en el simulador.</p>
        </div>
      )}
    </div>
  )
}
