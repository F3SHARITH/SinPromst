import { useCallback, useEffect, useState } from 'react'
import { IconBrandWhatsapp, IconBrandTelegram, IconRefresh } from '@tabler/icons-react'
import { actualizarPedidoTelegram, obtenerPedidosTelegram } from '../api'
import { useSesion } from '../sesion/SesionContexto'
import './asistente/asistente.css'

const CANALES = [
  { id: 'todos', titulo: 'Todos' },
  { id: 'telegram', titulo: 'Telegram', icono: IconBrandTelegram },
  { id: 'whatsapp', titulo: 'WhatsApp', icono: IconBrandWhatsapp },
]

export default function PedidosCanales() {
  const { esAdministrador } = useSesion()
  const [pedidos, setPedidos] = useState([])
  const [canal, setCanal] = useState('todos')
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true)
    try {
      const lista = await obtenerPedidosTelegram()
      setPedidos(lista.pedidos ?? [])
      setError('')
    } catch (e) { setError(e.message) } finally { if (!silencioso) setCargando(false) }
  }, [])

  useEffect(() => {
    cargar()
    const id = window.setInterval(() => cargar(true), 30000)
    return () => window.clearInterval(id)
  }, [cargar])

  async function cambiar(id, estado) {
    setOcupado(true); setError('')
    try { await actualizarPedidoTelegram(id, estado); await cargar() }
    catch (e) { setError(e.message) } finally { setOcupado(false) }
  }

  const visibles = pedidos.filter((pedido) => canal === 'todos' || pedido.canal === canal)
  return <>
    <div className="acciones-cabeza">
      <div><h1 className="pagina__titulo">Pedidos</h1><p className="pagina__bajada">Revisa las solicitudes que llegan por Telegram y WhatsApp.</p></div>
      <button className="boton boton--fantasma" type="button" onClick={() => cargar()} disabled={cargando}>
        <IconRefresh size={18} stroke={1.75} aria-hidden="true" /> Actualizar
      </button>
    </div>
    <div className="pedidos-canales" role="tablist" aria-label="Filtrar pedidos por canal">
      {CANALES.map(({ id, titulo, icono: Icono }) => <button key={id} className={`boton${canal === id ? ' boton--principal' : ''}`} type="button" role="tab" aria-selected={canal === id} onClick={() => setCanal(id)}>
        {Icono && <Icono size={17} stroke={1.75} aria-hidden="true" />}{titulo}
      </button>)}
    </div>
    {error && <p className="aviso aviso--error" role="alert">{error}</p>}
    {cargando ? <div className="esqueleto" style={{ height: 220, borderRadius: 16 }} /> : visibles.length === 0
      ? <section className="tarjeta vacio"><h2>No hay pedidos{canal !== 'todos' ? ` por ${canal}` : ''}</h2><p>Cuando llegue una solicitud, aparecerá aquí para que puedas revisarla.</p></section>
      : <section className="pedidos-canales__lista">{visibles.map((p) => <article className="telegram__pedido" key={p.id}>
        <div className="telegram__pedido-titulo"><strong>{p.canal === 'whatsapp' ? 'Solicitud de WhatsApp' : 'Pedido de Telegram'} · #{p.id?.slice(0, 8)}</strong><span className={`telegram__estado-pedido telegram__estado-pedido--${p.estado}`}>{p.estado}</span></div>
        <small>{new Date(p.fecha).toLocaleString('es-CO')} · {p.cliente}{p.telefono ? ` · ${p.telefono}` : ''}</small>
        {p.canal === 'whatsapp' ? <p className="pedidos-canales__detalle">{p.detalle}</p> : <>
          <ul>{p.items?.map((i) => <li key={i.producto_id}>{i.cantidad} × {i.nombre} · ${Number(i.total).toLocaleString('es-CO')}</li>)}</ul>
          <strong>Total estimado: ${Number(p.total).toLocaleString('es-CO')}</strong>
          <div className="pedidos-canales__entrega">
            {p.metodo_pago && <p><strong>Pago:</strong> {p.metodo_pago}</p>}
            {p.metodo_entrega && <p><strong>Entrega:</strong> {p.metodo_entrega === 'local' ? 'Recoger en el local' : 'Domicilio'}</p>}
            {p.metodo_entrega === 'domicilio' && p.direccion_entrega && <p><strong>Dirección:</strong> {p.direccion_entrega}</p>}
            {p.metodo_entrega === 'domicilio' && p.tiempo_estimado_minutos && <p><strong>Tiempo estimado:</strong> {p.tiempo_estimado_minutos} minutos</p>}
            {p.metodo_entrega === 'local' && p.direccion_tienda && <p><strong>Recogida en:</strong> {p.direccion_tienda}</p>}
            {p.metodo_entrega === 'local' && p.contacto_tienda && <p><strong>Contacto de la tienda:</strong> {p.contacto_tienda}</p>}
          </div>
        </>}
        {esAdministrador && p.estado === 'pendiente' && <div className="telegram__acciones">
          <button className="boton boton--principal" type="button" disabled={ocupado} onClick={() => cambiar(p.id, p.canal === 'whatsapp' ? 'atendido' : 'confirmado')}>{p.canal === 'whatsapp' ? 'Marcar atendido' : 'Confirmar'}</button>
          <button className="boton boton--fantasma" type="button" disabled={ocupado} onClick={() => cambiar(p.id, 'rechazado')}>Rechazar</button>
        </div>}
      </article>)}</section>}
  </>
}
