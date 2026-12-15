import { useCallback, useEffect, useState } from 'react'
import { conectarTelegram, desconectarTelegram, obtenerEstadoTelegram } from '../../api'

export default function Telegram({ onBotCambiado }) {
  const [conexion, setConexion] = useState(null)
  const [token, setToken] = useState('')
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true)
    try {
      const estado = await obtenerEstadoTelegram()
      setConexion(estado)
      // Avisa al Asistente para mostrar (o quitar) el botón "Probar asistente"
      if (!estado.conectado) onBotCambiado?.(null)
      else if (estado.bot?.username) onBotCambiado?.(`@${estado.bot.username}`)
      setError('')
    } catch (e) { setError(e.message) } finally { if (!silencioso) setCargando(false) }
  }, [onBotCambiado])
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
  return <section className="telegram">
    <div className="telegram__encabezado">
      <div><h2>Pedidos por Telegram</h2><p>Conecta un bot para consultar inventario y recibir pedidos pendientes de confirmar.</p></div>
      <button className="boton boton--fantasma" type="button" onClick={cargar} disabled={cargando}>Actualizar</button>
    </div>
    {error && <p className="aviso aviso--error" role="alert">{error}</p>}
    {mensaje && <p className="aviso aviso--info" role="status">{mensaje}</p>}
    {!conexion?.conectado ? <form className="telegram__conexion" onSubmit={guardar}>
      <label className="campo"><span>Token del bot de Telegram</span>
        <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Pégalo desde BotFather" required />
        <small className="campo__ayuda">El token se guarda cifrado en AWS y no se muestra después de conectarlo.</small>
      </label>
      <button className="boton boton--principal" disabled={ocupado || !token.trim()}>{ocupado ? 'Conectando…' : 'Conectar bot'}</button>
    </form> : <div className="telegram__estado">
      <p>Conectado con <strong>{conexion.bot?.username ? `@${conexion.bot.username}` : 'el bot de Telegram'}</strong></p>
      <button className="boton boton--fantasma" type="button" onClick={desconectar} disabled={ocupado}>Desconectar</button>
    </div>}
  </section>
}
