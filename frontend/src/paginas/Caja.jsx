// =====================================================================
// Caja.jsx · La caja registradora (administrador y colaborador)
// ---------------------------------------------------------------------
// Pensada primero para el celular de la tienda:
//   0. ABRIR LA CAJA con la base (sin caja abierta no se vende) — ver CajaTurno.jsx
//   1. Buscar el producto (nombre o código) y tocarlo para agregarlo
//   2. Ajustar cantidades con + y −
//   3. Elegir el cliente (o "cliente ocasional", o crear uno nuevo ahí mismo)
//   4. Canal (local, WhatsApp, Telegram, domicilio) y MEDIO DE PAGO (efectivo, Nequi…)
//   5. "Registrar venta": se guarda, se descuenta el inventario, suma al turno y sale el recibo
//   6. Durante el turno: entradas y salidas de plata; al final, CERRAR con arqueo
// El PRECIO lo pone el servidor (no el navegador): así nadie lo cambia.
// =====================================================================

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { IconCash, IconMinus, IconPlus, IconSearch, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { crearClienteCaja, obtenerClientesCaja, obtenerProductos, obtenerTurno, registrarVenta } from '../api'
import { AbrirCaja, BarraTurno, HistorialTurnos, MEDIOS_PAGO, ModalCierre, ModalMovimiento } from './CajaTurno'
import { useSesion } from '../sesion/SesionContexto'
import { useAviso } from '../diseno/Avisos'
import { formatearPesos } from '../formato'
import './caja.css'
import './inicio.css'

const CANALES = [
  { valor: 'local', etiqueta: 'En el local' },
  { valor: 'whatsapp', etiqueta: 'WhatsApp' },
  { valor: 'telegram', etiqueta: 'Telegram' },
  { valor: 'domicilio', etiqueta: 'Domicilio' },
]
const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Recibo de la venta (mismo estilo de tiquete de caja del Inicio)
function Recibo({ venta, alCerrar }) {
  return (
    <section className="caja-recibo entrada" aria-live="polite">
      {/* El tiquete "sale de la impresora" y encima cae el sello PAGADO */}
      <figure className="tiquete imprimir caja-recibo__tiquete" aria-label={`Venta registrada por ${formatearPesos(venta.total)}`}>
        <span className="sello sello--verde caja-recibo__sello" style={{ '--retraso-sello': '380ms' }} aria-hidden="true">Pagado</span>
        <figcaption className="tiquete__cabeza">
          <strong>Venta registrada</strong>
          <span>{venta.fecha} · {venta.hora}</span>
          <span>{venta.cliente ? venta.cliente.nombre : 'Cliente ocasional'} · {CANALES.find((c) => c.valor === venta.canal)?.etiqueta}</span>
          <span>Pago: {MEDIOS_PAGO.find((m) => m.valor === venta.medio_pago)?.etiqueta ?? 'Efectivo'}</span>
        </figcaption>
        <ul className="tiquete__lineas">
          {venta.items.map((item) => (
            <li key={item.producto_id}>
              <span className="tiquete__concepto">{item.cantidad} × {item.nombre}</span>
              <span className="tiquete__valor">{formatearPesos(item.total)}</span>
            </li>
          ))}
        </ul>
        <p className="tiquete__total"><span>TOTAL</span><span>{formatearPesos(venta.total)}</span></p>
        <p className="tiquete__pie">{venta.modo_demo ? 'Modo demo: venta de práctica' : `N.º ${venta.venta_id}`}</p>
      </figure>
      <button className="boton boton--principal" type="button" onClick={alCerrar}>Nueva venta</button>
    </section>
  )
}

export default function Caja() {
  const { esAdministrador } = useSesion()
  const avisar = useAviso()
  const [productos, setProductos] = useState(null)
  const [clientes, setClientes] = useState([])
  const [buscar, setBuscar] = useState('')
  const [carrito, setCarrito] = useState({}) // { producto_id: cantidad }
  const [clienteId, setClienteId] = useState('')
  const [canal, setCanal] = useState('local')
  const [medioPago, setMedioPago] = useState('efectivo')
  const [turno, setTurno] = useState(undefined) // undefined = cargando · null = caja cerrada
  const [movimiento, setMovimiento] = useState('') // "" | "entrada" | "salida" (modal abierto)
  const [cerrando, setCerrando] = useState(false)
  const [nuevoCliente, setNuevoCliente] = useState(null) // { nombre, barrio, telefono } mientras se crea
  const [erroresCliente, setErroresCliente] = useState({})
  const [venta, setVenta] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  // 0. ¿Está abierta la caja? (el turno trae los totales del día)
  function cargarTurno() {
    obtenerTurno().then((d) => setTurno(d.turno)).catch((e) => { setTurno(null); setError(e.message) })
  }

  // Productos (los retirados no se venden), clientes y turno del negocio
  function cargar() {
    obtenerProductos()
      .then((d) => setProductos(d.productos.filter((p) => p.activo !== false)))
      .catch((e) => setError(e.message))
    obtenerClientesCaja().then((d) => setClientes(d.clientes)).catch(() => {})
    cargarTurno()
  }
  useEffect(cargar, [])

  // 1. Búsqueda (sin tildes ni mayúsculas)
  const visibles = useMemo(() => {
    const texto = sinTildes(buscar.trim())
    return (productos ?? []).filter((p) => !texto || sinTildes(p.nombre).includes(texto) || sinTildes(p.producto_id).includes(texto))
  }, [productos, buscar])

  // 2. Carrito
  const lineas = Object.entries(carrito).map(([id, cantidad]) => ({ producto: productos.find((p) => p.producto_id === id), cantidad }))
  const total = lineas.reduce((suma, l) => suma + l.producto.precio * l.cantidad, 0)

  function cambiarCantidad(producto, cambio) {
    setCarrito((actual) => {
      // Un servicio no tiene existencias (inventario_actual = null): no hay tope
      const tope = producto.tipo === 'servicio' ? 1000 : producto.inventario_actual
      const nueva = Math.min((actual[producto.producto_id] ?? 0) + cambio, tope)
      const copia = { ...actual }
      if (nueva <= 0) delete copia[producto.producto_id]
      else copia[producto.producto_id] = nueva
      return copia
    })
  }

  // 3. Cliente nuevo desde la caja
  async function guardarCliente(evento) {
    evento.preventDefault()
    setErroresCliente({})
    try {
      const { cliente, modo_demo } = await crearClienteCaja(nuevoCliente)
      setClientes((lista) => [...lista, cliente])
      setClienteId(modo_demo ? '' : cliente.cliente_id)
      setNuevoCliente(null)
      avisar(modo_demo ? 'Modo demo: el cliente no se guarda.' : `${cliente.nombre} quedó guardado`)
    } catch (e) {
      setErroresCliente({ ...e.errores, general: Object.keys(e.errores ?? {}).length ? '' : e.message })
    }
  }

  // 5. Registrar la venta
  async function cobrar() {
    setOcupado(true)
    setError('')
    try {
      const resultado = await registrarVenta({
        items: lineas.map((l) => ({ producto_id: l.producto.producto_id, cantidad: l.cantidad })),
        cliente_id: clienteId,
        canal,
        medio_pago: medioPago,
      })
      setVenta(resultado)
      cargarTurno() // los totales de la caja cambiaron
      // El inventario que se ve baja de inmediato (el servidor ya lo descontó)
      if (!resultado.modo_demo) {
        setProductos((lista) => lista.map((p) => {
          const item = resultado.items.find((i) => i.producto_id === p.producto_id)
          return item ? { ...p, inventario_actual: item.quedan } : p
        }))
      }
    } catch (e) {
      setError(e.message)
      if (e.estado === 409 && /abre la caja/i.test(e.message)) cargarTurno() // alguien cerró la caja
    } finally {
      setOcupado(false)
    }
  }

  function nuevaVenta() {
    setVenta(null)
    setCarrito({})
    setClienteId('')
    setCanal('local')
    setMedioPago('efectivo')
  }

  if (venta) return <Recibo venta={venta} alCerrar={nuevaVenta} />

  // 0. Mientras se sabe si la caja está abierta
  if (turno === undefined) return <div className="esqueleto" style={{ height: 320, borderRadius: 12 }} />

  // 0. Caja cerrada: primero hay que abrirla (el dueño ve también los cierres anteriores)
  if (turno === null) {
    return (
      <>
        <h1 className="pagina__titulo">Caja</h1>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <AbrirCaja alAbrir={(abierto) => { setTurno(abierto); setError('') }} />
        {esAdministrador && <HistorialTurnos />}
      </>
    )
  }

  // Sin productos no hay qué vender: se explica qué hacer
  if (productos && !productos.length) {
    return (
      <section className="tarjeta vacio entrada">
        <IconCash size={40} stroke={1.5} aria-hidden="true" />
        <h2>Aún no hay productos para vender</h2>
        {esAdministrador
          ? <><p>Carga tu lista de productos con su precio y existencias.</p><Link className="boton boton--principal" to="/app/cargar-datos?tipo=productos">Cargar productos</Link></>
          : <p>Pídele al administrador del negocio que cargue los productos.</p>}
      </section>
    )
  }

  return (
    <>
      <h1 className="pagina__titulo">Caja</h1>
      <p className="pagina__bajada">Toca los productos para armar la venta. El inventario se descuenta solo.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 0. La caja abierta: totales del turno, entradas, salidas y cierre */}
      <BarraTurno turno={turno} alMovimiento={setMovimiento} alCerrar={() => setCerrando(true)} />
      {movimiento && (
        <ModalMovimiento tipoInicial={movimiento} esDueno={esAdministrador} alCancelar={() => setMovimiento('')}
          alGuardar={(r) => { setMovimiento(''); setTurno(r.turno); avisar(r.modo_demo ? 'Movimiento agregado al turno de práctica.' : 'Movimiento guardado') }} />
      )}
      {cerrando && (
        <ModalCierre turno={turno} alCancelar={() => setCerrando(false)}
          alCerrar={() => { setCerrando(false); setTurno(null) }} />
      )}

      <div className="caja">
        {/* 1. Productos */}
        <section className="caja-productos" aria-label="Productos">
          <label className="caja-buscar">
            <IconSearch size={18} stroke={1.75} aria-hidden="true" />
            <span className="sr-only">Buscar producto</span>
            <input type="search" placeholder="Buscar por nombre o código" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </label>
          {!productos && <div className="esqueleto" style={{ height: 240, borderRadius: 12 }} />}
          <ul className="caja-lista">
            {visibles.map((p) => {
              const enCarrito = carrito[p.producto_id] ?? 0
              const esServicio = p.tipo === 'servicio'
              const agotado = !esServicio && p.inventario_actual - enCarrito <= 0
              return (
                <li key={p.producto_id}>
                  <button type="button" className={`caja-producto${enCarrito ? ' elegido' : ''}`} disabled={agotado}
                    onClick={() => cambiarCantidad(p, 1)} aria-label={`Agregar ${p.nombre}, ${formatearPesos(p.precio)}`}>
                    <span className="caja-producto__nombre">{p.nombre}</span>
                    <span className="caja-producto__precio">{formatearPesos(p.precio)}</span>
                    <span className={`caja-producto__quedan${!esServicio && p.inventario_actual <= (p.stock_minimo ?? 5) ? ' poco' : ''}`}>
                      {esServicio ? 'Servicio' : agotado && !enCarrito ? 'Agotado' : `Quedan ${p.inventario_actual - enCarrito}`}
                    </span>
                    {enCarrito > 0 && <span className="caja-producto__contador" aria-hidden="true">{enCarrito}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          {productos && !visibles.length && <p className="campo__ayuda">Ningún producto coincide con "{buscar}".</p>}
        </section>

        {/* 2 a 5. La venta */}
        {/* Celular: barra fija con el total que lleva a la venta (sin tener que bajar por toda la lista).
            Va en document.body (portal) porque la animación de entrada de la página no deja "fijar" nada adentro */}
        {lineas.length > 0 && createPortal(
          <button type="button" className="caja-resumen-movil"
            onClick={() => document.getElementById('venta-actual')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            <span>{lineas.reduce((suma, l) => suma + l.cantidad, 0)} en la venta</span>
            <strong>{formatearPesos(total)} · Cobrar</strong>
          </button>,
          document.body,
        )}

        <section className="caja-venta tarjeta" aria-label="Venta actual" id="venta-actual">
          <h2 className="tablero-subtitulo">Venta actual</h2>
          {!lineas.length && <p className="campo__ayuda">Toca un producto para empezar.</p>}
          <ul className="caja-lineas">
            {lineas.map(({ producto, cantidad }) => (
              <li key={producto.producto_id}>
                <span className="caja-lineas__nombre">{producto.nombre}<small>{formatearPesos(producto.precio)} c/u</small></span>
                <span className="caja-lineas__cantidad">
                  <button type="button" className="boton-icono" onClick={() => cambiarCantidad(producto, -1)} aria-label={`Quitar uno de ${producto.nombre}`}>
                    {cantidad === 1 ? <IconTrash size={16} stroke={1.75} /> : <IconMinus size={16} stroke={1.75} />}
                  </button>
                  <strong aria-live="polite">{cantidad}</strong>
                  <button type="button" className="boton-icono" onClick={() => cambiarCantidad(producto, 1)}
                    disabled={producto.tipo !== 'servicio' && cantidad >= producto.inventario_actual} aria-label={`Agregar uno de ${producto.nombre}`}>
                    <IconPlus size={16} stroke={1.75} />
                  </button>
                </span>
                <span className="caja-lineas__total">{formatearPesos(producto.precio * cantidad)}</span>
              </li>
            ))}
          </ul>

          {/* 3. Cliente */}
          <div className="campo">
            <label htmlFor="caja-cliente">Cliente</label>
            <div className="caja-cliente">
              <select id="caja-cliente" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Cliente ocasional</option>
                {clientes.map((c) => <option key={c.cliente_id} value={c.cliente_id}>{c.nombre}{c.barrio ? ` · ${c.barrio}` : ''}</option>)}
              </select>
              <button type="button" className="boton" onClick={() => setNuevoCliente({ nombre: '', barrio: '', telefono: '' })}>
                <IconUserPlus size={18} stroke={1.75} aria-hidden="true" /> Nuevo
              </button>
            </div>
          </div>
          {nuevoCliente && (
            <form className="caja-nuevo-cliente entrada" onSubmit={guardarCliente} noValidate>
              <div className="campo">
                <label htmlFor="nc-nombre">Nombre</label>
                <input id="nc-nombre" value={nuevoCliente.nombre} autoFocus
                  onChange={(e) => setNuevoCliente({ ...nuevoCliente, nombre: e.target.value })} aria-invalid={Boolean(erroresCliente.nombre)} />
                {erroresCliente.nombre && <span className="campo__error">{erroresCliente.nombre}</span>}
              </div>
              <div className="negocio-fila">
                <div className="campo">
                  <label htmlFor="nc-barrio">Barrio</label>
                  <input id="nc-barrio" value={nuevoCliente.barrio} onChange={(e) => setNuevoCliente({ ...nuevoCliente, barrio: e.target.value })} />
                </div>
                <div className="campo">
                  <label htmlFor="nc-telefono">Celular (opcional)</label>
                  <input id="nc-telefono" inputMode="tel" placeholder="3001234567" value={nuevoCliente.telefono}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, telefono: e.target.value })} aria-invalid={Boolean(erroresCliente.telefono)} />
                  {erroresCliente.telefono && <span className="campo__error">{erroresCliente.telefono}</span>}
                </div>
              </div>
              <p className="campo__ayuda">Guarda el celular solo si el cliente te autoriza a escribirle.</p>
              {erroresCliente.general && <p className="aviso aviso--error" role="alert">{erroresCliente.general}</p>}
              <div className="caja-cliente">
                <button type="button" className="boton boton--fantasma" onClick={() => setNuevoCliente(null)}>Cancelar</button>
                <button type="submit" className="boton">Guardar cliente</button>
              </div>
            </form>
          )}

          {/* 4. Canal */}
          <fieldset className="caja-canal">
            <legend>¿Por dónde fue la venta?</legend>
            {CANALES.map((c) => (
              <label key={c.valor} className={canal === c.valor ? 'activo' : ''}>
                <input type="radio" name="canal" value={c.valor} checked={canal === c.valor} onChange={() => setCanal(c.valor)} />
                {c.etiqueta}
              </label>
            ))}
          </fieldset>

          {/* 4b. Medio de pago: decide en qué parte de la caja cae la plata */}
          <fieldset className="caja-canal">
            <legend>¿Cómo pagó?</legend>
            {MEDIOS_PAGO.map((m) => (
              <label key={m.valor} className={medioPago === m.valor ? 'activo' : ''}>
                <input type="radio" name="medio_pago" value={m.valor} checked={medioPago === m.valor} onChange={() => setMedioPago(m.valor)} />
                {m.etiqueta}
              </label>
            ))}
          </fieldset>

          {/* 5. Total y cobrar */}
          <p className="caja-total"><span>Total</span><strong>{formatearPesos(total)}</strong></p>
          <button className="boton boton--principal caja-cobrar" type="button" disabled={!lineas.length || ocupado} onClick={cobrar}>
            <IconCash size={20} stroke={1.75} aria-hidden="true" /> {ocupado ? 'Registrando…' : 'Registrar venta'}
          </button>
        </section>
      </div>
    </>
  )
}
