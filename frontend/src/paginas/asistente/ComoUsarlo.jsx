import { useState } from 'react'
import { Link } from 'react-router'
import { IconBolt, IconBrandTelegram, IconBrandWhatsapp, IconCopy, IconMessageChatbot, IconSettings, IconUserCheck } from '@tabler/icons-react'
import { URL_WEBHOOK } from '../../api'
import { useAviso } from '../../diseno/Avisos'

const PASOS_COMUNES = [
  { icono: IconSettings, titulo: 'Completa la información del negocio', texto: 'Configura horario, domicilio, formas de pago y preguntas frecuentes. El asistente usa estos datos para responder.' },
  { icono: IconMessageChatbot, titulo: 'Pruébalo antes de atender clientes', texto: 'Usa el simulador para revisar cómo responde a preguntas comunes y ajustar el tono.' },
]

export default function ComoUsarlo({ esAdministrador }) {
  const avisar = useAviso()
  const [canal, setCanal] = useState('whatsapp')

  async function copiarUrl() {
    try {
      await navigator.clipboard.writeText(URL_WEBHOOK)
      avisar('URL del webhook copiada.')
    } catch {
      avisar('No se pudo copiar. Selecciónala y cópiala a mano.')
    }
  }

  const pasos = canal === 'telegram'
    ? [
      { icono: IconBrandTelegram, titulo: 'Conecta el bot', texto: 'En la pestaña Telegram, pega el token que te entrega BotFather y confirma que aparezca como conectado.' },
      { icono: IconMessageChatbot, titulo: 'Consulta productos o inicia el pedido', texto: 'En el chat del bot escribe /start. Para consultar, escribe el nombre del producto; si no coincide, el bot puede mostrar alternativas disponibles.' },
      { icono: IconBolt, titulo: 'Arma y revisa el pedido', texto: 'Escribe /pedido y sigue las preguntas del bot. Elige una sugerencia por su número, añade productos y escribe “finalizar” cuando termines.' },
    ]
    : [
      { icono: IconBrandWhatsapp, titulo: 'Conecta WhatsApp Business', texto: 'Configura el número de WhatsApp Business con Meta y el webhook de VendeMás para que el asistente reciba los mensajes.' },
      { icono: IconMessageChatbot, titulo: 'El asistente responde consultas', texto: 'Puede responder preguntas básicas usando los productos y la información configurada en tu negocio.' },
      { icono: IconUserCheck, titulo: 'Revisa las solicitudes de pedido', texto: 'Cuando el asistente identifica un pedido, aparece como solicitud pendiente en Pedidos. Revisa el mensaje y contacta al cliente para confirmar los detalles.' },
    ]

  return <div className="guia">
    <div className="pestanas guia-canales" role="tablist" aria-label="Guías por canal">
      <button type="button" role="tab" aria-selected={canal === 'whatsapp'} className={`pestana${canal === 'whatsapp' ? ' activa' : ''}`} onClick={() => setCanal('whatsapp')}><IconBrandWhatsapp size={17} /> WhatsApp</button>
      <button type="button" role="tab" aria-selected={canal === 'telegram'} className={`pestana${canal === 'telegram' ? ' activa' : ''}`} onClick={() => setCanal('telegram')}><IconBrandTelegram size={17} /> Telegram</button>
    </div>

    <ol className="guia__pasos escalonado">
      {PASOS_COMUNES.map(({ icono: Icono, titulo, texto }, i) => <li key={titulo} className="tarjeta guia__paso">
        <span className="guia__numero">{i + 1}</span><Icono size={26} stroke={1.5} aria-hidden="true" /><h3>{titulo}</h3><p>{texto}</p>
      </li>)}
      {pasos.map(({ icono: Icono, titulo, texto }, i) => <li key={`${canal}-${titulo}`} className="tarjeta guia__paso">
        <span className="guia__numero">{i + PASOS_COMUNES.length + 1}</span><Icono size={26} stroke={1.5} aria-hidden="true" /><h3>{titulo}</h3><p>{texto}</p>
      </li>)}
    </ol>

    {canal === 'telegram' ? <div className="tarjeta guia__meta">
      <h3>Seguimiento de Telegram</h3>
      <p>Al finalizar, el pedido queda pendiente y el cliente recibe una confirmación en el chat. Revísalo en <Link to="/app/pedidos">Pedidos</Link>. Después de confirmar con el cliente, registra la venta en Caja.</p>
      <p className="campo__ayuda">El inventario se consulta en el negocio conectado. Las sugerencias solo incluyen productos disponibles.</p>
    </div> : <>
      <div className="guia__reglas">
        <div className="tarjeta guia__regla guia__regla--sola"><h3><IconBolt size={20} stroke={1.75} aria-hidden="true" /> Responde por sí solo</h3><ul><li>Precios y disponibilidad del inventario</li><li>Horario, domicilio y formas de pago configurados</li><li>Preguntas frecuentes del negocio</li></ul></div>
        <div className="tarjeta guia__regla guia__regla--persona"><h3><IconUserCheck size={20} stroke={1.75} aria-hidden="true" /> Requiere revisión</h3><ul><li>Pedidos y mensajes que necesitan atención humana</li><li>Reclamos o devoluciones</li><li>Preguntas que no se pueden responder con los datos configurados</li></ul></div>
      </div>
      {esAdministrador && URL_WEBHOOK && <div className="tarjeta guia__meta">
        <h3>Configura el webhook de Meta</h3>
        <ol><li>En Meta for Developers configura una app con el producto WhatsApp y verifica tu número.</li><li>En Webhooks, registra esta URL y el token de verificación que configuró el equipo:</li></ol>
        <div className="guia__url"><code>{URL_WEBHOOK}</code><button className="boton" type="button" onClick={copiarUrl}><IconCopy size={16} stroke={1.75} aria-hidden="true" /> Copiar</button></div>
        <p className="campo__ayuda">La cuenta real debe estar configurada en AWS para que WhatsApp entregue los mensajes.</p>
      </div>}
    </>}
  </div>
}
