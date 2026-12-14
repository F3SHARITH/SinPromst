import { useCallback, useEffect, useState } from 'react'
import { actualizarPedidoTelegram, conectarTelegram, desconectarTelegram, obtenerEstadoTelegram, obtenerPedidosTelegram } from '../../api'

export default function Telegram({ soloLectura = false, onBotCambiado }) {
  const [conexion, setConexion] = useState(null)
  const [pedidos, setPedidos] = useState([])
  const [token, setToken] = useState('')
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true)
    try {
      const [estado, lista] = await Promise.all([
        soloLectura ? Promise.resolve(null) : obtenerEstadoTelegram(),
        obtenerPedidosTelegram(),
      ])
      if (!soloLectura) {
        setConexion(estado)
        if (!estado.conectado) onBotCambiado?.(null)
        else if (estado.bot?.username) onBotCambiado?.(`@${estado.bot.username}`)
      }
      setPedidos(lista.pedidos ?? [])
      setError('')
    } catch (e) { setError(e.message) } finally { if (!silencioso) setCargando(false) }
  }, [soloLectura, onBotCambiado])
  useEffect(() => {
    cargar()
    const id = window.setInterval(() => cargar(true), 30000)
    return () => window.clearInterval(id)
  }, [cargar])

  async function guardar(e) {
    e.preventDefault(); setOcupado(true); setError(''); setMensaje('')
    try {
      const estado = await conectarTelegram(token)
      setToken('')
      // 1. En la demo no se conecta nada: solo se muestra el aviso
      if (estado?.modo_demo) return setMensaje(estado.aviso)
      // 2. En un negocio real, AWS debe confirmar la conexión
      if (!estado?.conectado) throw new Error('AWS no confirmó la conexión del bot. Actualiza el estado e inténtalo de nuevo.')
      setConexion(estado)
      if (estado.bot?.username) onBotCambiado?.(`@${estado.bot.username}`)
      setMensaje(estado.bot?.username
        ? `Bot @${estado.bot.username} conectado.`
        : 'AWS aceptó la conexión, pero no devolvió el usuario del bot. Actualiza el estado para verificarla.')
      await cargar()
    } catch (e) { setError(e.message) } finally { setOcupado(false) }
  }
  async function desconectar() {
    setOcupado(true); setError(''); setMensaje('')
    try {
      const estado = await desconectarTelegram()
      if (estado.modo_demo) return setMensaje(estado.aviso)
      setConexion({ conectado: false }); setMensaje('Bot desconectado.')
      onBotCambiado?.(null)
    }
    catch (e) { setError(e.message) } finally { setOcupado(false) }
  }
  async function cambiar(id, estado) {
    setOcupado(true); setError('')
    try { await actualizarPedidoTelegram(id, estado); await cargar() }
    catch (e) { setError(e.message) } finally { setOcupado(false) }
  }

  return <section className="telegram">
    <div className="telegram__encabezado">
      <div><h2>Pedidos por Telegram</h2><p>Conecta un bot para consultar inventario y recibir pedidos pendientes de confirmar.</p></div>
      <button className="boton boton--fantasma" type="button" onClick={cargar} disabled={cargando}>Actualizar</button>
    </div>
    {error && <p className="aviso aviso--error" role="alert">{error}</p>}
    {mensaje && <p className="aviso aviso--info" role="status">{mensaje}</p>}
    {!soloLectura && (!conexion?.conectado ? <form className="telegram__conexion" onSubmit={guardar}>
      <label className="campo"><span>Token del bot de Telegram</span>
        <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Pégalo desde BotFather" required />
        <small className="campo__ayuda">El token se guarda cifrado en AWS y no se muestra después de conectarlo.</small>
      </label>
      <button className="boton boton--principal" disabled={ocupado || !token.trim()}>{ocupado ? 'Conectando…' : 'Conectar bot'}</button>
    </form> : <div className="telegram__estado">
      <p>Conectado con <strong>{conexion.bot?.username ? `@${conexion.bot.username}` : 'el bot de Telegram'}</strong></p>
      <button className="boton boton--fantasma" type="button" onClick={desconectar} disabled={ocupado}>Desconectar</button>
    </div>)}
    {!soloLectura && <div className="telegram__instrucciones">
      <strong>Cómo hacer un pedido</strong>
      <p>En el chat con el bot: <code>/pedido 2 Arroz 1 kg, 1 Leche 1 L</code> (ejemplo con los datos de prueba). En la tienda real, usa el nombre exacto que aparece en Productos. Para consultar disponibilidad, envía el nombre del producto.</p>
      <p>El bot comprueba las cantidades con el inventario de la tienda. El pedido queda pendiente; revísalo aquí y registra la venta en Caja después de confirmar.</p>
    </div>}
    <div className="telegram__lista">
      <h3>Pedidos recibidos</h3>
      {cargando ? <p>Cargando pedidos…</p> : pedidos.length === 0 ? <p>Aún no hay pedidos de Telegram.</p> : pedidos.map((p) => <article className="telegram__pedido" key={p.id}>
        <div className="telegram__pedido-titulo"><strong>Pedido #{p.id?.slice(0, 8)}</strong><span className={`telegram__estado-pedido telegram__estado-pedido--${p.estado}`}>{p.estado}</span></div>
        <small>{new Date(p.fecha).toLocaleString('es-CO')} · {p.cliente}</small>
        <ul>{p.items?.map((i) => <li key={i.producto_id}>{i.cantidad} × {i.nombre} · ${Number(i.total).toLocaleString('es-CO')}</li>)}</ul>
        <strong>Total: ${Number(p.total).toLocaleString('es-CO')}</strong>
        {!soloLectura && p.estado === 'pendiente' && <div className="telegram__acciones">
          <button className="boton boton--principal" type="button" disabled={ocupado} onClick={() => cambiar(p.id, 'confirmado')}>Confirmar</button>
          <button className="boton boton--fantasma" type="button" disabled={ocupado} onClick={() => cambiar(p.id, 'rechazado')}>Rechazar</button>
        </div>}
      </article>)}
    </div>
  </section>
}
