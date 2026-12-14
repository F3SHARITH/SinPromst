// =====================================================================
// CajaTurno.jsx · Piezas del "turno de caja" que usa Caja.jsx
// ---------------------------------------------------------------------
//   AbrirCaja        → la caja está cerrada: escribir la base y abrir
//   BarraTurno       → la caja está abierta: totales y botones
//   ModalMovimiento  → anotar una entrada o salida de plata
//   ModalCierre      → contar el efectivo y cerrar (arqueo)
//   HistorialTurnos  → turnos anteriores con su diferencia (solo el dueño)
// Las cuentas las hace el servidor (amplify/functions/caja/turnos.ts):
//   efectivo esperado = base + ventas en efectivo + entradas − salidas
// =====================================================================

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconArrowDownLeft, IconArrowUpRight, IconCashRegister, IconLock } from '@tabler/icons-react'
import { abrirTurno, cerrarTurno, obtenerTurnos, registrarMovimiento } from '../api'
import { formatearPesos } from '../formato'

export const MEDIOS_PAGO = [
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'nequi', etiqueta: 'Nequi' },
  { valor: 'daviplata', etiqueta: 'Daviplata' },
  { valor: 'tarjeta', etiqueta: 'Tarjeta' },
  { valor: 'transferencia', etiqueta: 'Transferencia' },
]

const CATEGORIAS = {
  salida: [
    { valor: 'proveedor', etiqueta: 'Pago a proveedor' },
    { valor: 'gasto', etiqueta: 'Gasto del local (servicios, aseo…)' },
    { valor: 'salario', etiqueta: 'Salario o pago a empleado', soloDueno: true },
    { valor: 'retiro', etiqueta: 'Retiro del dueño', soloDueno: true },
    { valor: 'otro', etiqueta: 'Otra salida' },
  ],
  entrada: [
    { valor: 'aporte', etiqueta: 'Aporte de efectivo (más sencillo, préstamo…)' },
    { valor: 'otro', etiqueta: 'Otra entrada' },
  ],
}

// Las ventanas (modales) se dibujan directo en <body>: si quedaran dentro de la página,
// la animación de entrada "atraparía" su posición fija y se verían cortadas.
const Ventana = ({ children }) => createPortal(children, document.body)

// Solo números: "12.500" o "12500" → "12500"
const soloDigitos = (texto) => texto.replace(/\D/g, '').slice(0, 9)
const hora = (iso) => new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })

// ---------- La caja está cerrada ----------
export function AbrirCaja({ alAbrir }) {
  const [base, setBase] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function abrir(evento) {
    evento.preventDefault()
    if (base === '') return setError('Escribe con cuánto efectivo empieza la caja (puede ser 0).')
    setOcupado(true)
    setError('')
    try {
      const { turno } = await abrirTurno(Number(base))
      alAbrir(turno)
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="tarjeta turno-abrir entrada">
      <IconCashRegister size={40} stroke={1.5} aria-hidden="true" />
      <h2>Abre la caja para empezar a vender</h2>
      <p>Cuenta el efectivo con que empiezas (la "base"). Al cerrar, VendeMás te dice si la caja cuadró.</p>
      <form className="turno-abrir__form" onSubmit={abrir} noValidate>
        <div className="campo">
          <label htmlFor="base">Base en efectivo</label>
          <input id="base" inputMode="numeric" placeholder="Ej: 100000" value={base}
            onChange={(e) => { setBase(soloDigitos(e.target.value)); setError('') }} aria-invalid={Boolean(error)} />
          {base && <span className="campo__ayuda">{formatearPesos(Number(base))}</span>}
          {error && <span className="campo__error">{error}</span>}
        </div>
        <button className="boton boton--principal" type="submit" disabled={ocupado}>{ocupado ? 'Abriendo…' : 'Abrir caja'}</button>
      </form>
    </section>
  )
}

// ---------- La caja está abierta: resumen y botones ----------
export function BarraTurno({ turno, alMovimiento, alCerrar }) {
  return (
    <section className="turno-barra tarjeta entrada" aria-label="Caja abierta">
      <div className="turno-barra__datos">
        <span className="turno-barra__estado"><span className="punto-verde" aria-hidden="true" /> Caja abierta desde las {hora(turno.abierto_en)}</span>
        <dl>
          <div><dt>Base</dt><dd>{formatearPesos(turno.base)}</dd></div>
          <div><dt>Ventas ({turno.cantidad_ventas})</dt><dd>{formatearPesos(turno.total_ventas)}</dd></div>
          <div><dt>Entradas</dt><dd>{formatearPesos(turno.entradas)}</dd></div>
          <div><dt>Salidas</dt><dd>{formatearPesos(turno.salidas)}</dd></div>
          <div className="turno-barra__esperado"><dt>Efectivo en caja</dt><dd>{formatearPesos(turno.efectivo_esperado)}</dd></div>
        </dl>
      </div>
      <div className="turno-barra__botones">
        <button className="boton" type="button" onClick={() => alMovimiento('entrada')}>
          <IconArrowDownLeft size={18} stroke={1.75} aria-hidden="true" /> Entrada
        </button>
        <button className="boton" type="button" onClick={() => alMovimiento('salida')}>
          <IconArrowUpRight size={18} stroke={1.75} aria-hidden="true" /> Salida
        </button>
        <button className="boton boton--principal" type="button" onClick={alCerrar}>
          <IconLock size={18} stroke={1.75} aria-hidden="true" /> Cerrar caja
        </button>
      </div>
    </section>
  )
}

// ---------- Anotar una entrada o salida ----------
export function ModalMovimiento({ tipoInicial, esDueno, alGuardar, alCancelar }) {
  const [tipo, setTipo] = useState(tipoInicial)
  const opciones = CATEGORIAS[tipo].filter((c) => esDueno || !c.soloDueno)
  const [categoria, setCategoria] = useState(opciones[0].valor)
  const [valor, setValor] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  function cambiarTipo(nuevo) {
    setTipo(nuevo)
    setCategoria(CATEGORIAS[nuevo][0].valor)
    setError('')
  }

  async function guardar(evento) {
    evento.preventDefault()
    if (!Number(valor)) return setError('Escribe el valor en pesos.')
    if (categoria === 'otro' && descripcion.trim().length < 3) return setError('Explica en la descripción de qué es.')
    setOcupado(true)
    try {
      const resultado = await registrarMovimiento({ tipo, categoria, valor: Number(valor), descripcion })
      alGuardar(resultado)
    } catch (e) {
      setError(e.message)
      setOcupado(false)
    }
  }

  return (
    <Ventana>
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-movimiento">
        <form className="modal entrada" onSubmit={guardar} noValidate>
          <h2 id="titulo-movimiento">{tipo === 'salida' ? 'Sacar plata de la caja' : 'Meter plata a la caja'}</h2>
          <div className="pestanas" role="tablist">
            <button type="button" role="tab" aria-selected={tipo === 'salida'} className={tipo === 'salida' ? 'activa' : ''} onClick={() => cambiarTipo('salida')}>Salida</button>
            <button type="button" role="tab" aria-selected={tipo === 'entrada'} className={tipo === 'entrada' ? 'activa' : ''} onClick={() => cambiarTipo('entrada')}>Entrada</button>
          </div>
          <div className="campo">
            <label htmlFor="mov-categoria">¿De qué es?</label>
            <select id="mov-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {opciones.map((c) => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
            </select>
            {!esDueno && tipo === 'salida' && <span className="campo__ayuda">Los salarios y retiros los registra el dueño.</span>}
          </div>
          <div className="campo">
            <label htmlFor="mov-valor">Valor</label>
            <input id="mov-valor" inputMode="numeric" placeholder="Ej: 45000" value={valor}
              onChange={(e) => { setValor(soloDigitos(e.target.value)); setError('') }} />
            {valor && <span className="campo__ayuda">{formatearPesos(Number(valor))}</span>}
          </div>
          <div className="campo">
            <label htmlFor="mov-descripcion">Descripción {categoria !== 'otro' && <span className="campo__ayuda">(opcional)</span>}</label>
            <input id="mov-descripcion" maxLength={120} placeholder="Ej: Factura del proveedor de gaseosas" value={descripcion}
              onChange={(e) => { setDescripcion(e.target.value); setError('') }} />
          </div>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}
          <div className="modal__botones">
            <button className="boton boton--fantasma" type="button" onClick={alCancelar}>Cancelar</button>
            <button className="boton boton--principal" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      </div>
    </Ventana>
  )
}

// ---------- Cerrar la caja (arqueo) ----------
export function ModalCierre({ turno, alCerrar, alCancelar }) {
  const [contado, setContado] = useState('')
  const [nota, setNota] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState(null) // el turno ya cerrado, con su diferencia

  async function cerrar(evento) {
    evento.preventDefault()
    if (contado === '') return setError('Cuenta el efectivo y escribe cuánto hay (puede ser 0).')
    setOcupado(true)
    try {
      const respuesta = await cerrarTurno(Number(contado), nota)
      setResultado(respuesta.turno)
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  // Después de cerrar: ¿cuadró, sobró o faltó?
  if (resultado) {
    const d = resultado.diferencia
    return (
      <Ventana>
      <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-cierre">
          <div className="modal entrada">
            {/* El sello cae sobre el cierre: verde si cuadró, naranja si sobró, rojo si faltó */}
            <span className={`sello ${d === 0 ? 'sello--verde' : d > 0 ? 'sello--naranja' : 'sello--rojo'}`} style={{ justifySelf: 'center' }}>
              {d === 0 ? 'Cuadró' : d > 0 ? 'Sobró' : 'Faltó'}
            </span>
            <h2 id="titulo-cierre">{d === 0 ? 'La caja cuadró' : d > 0 ? `Sobran ${formatearPesos(d)}` : `Faltan ${formatearPesos(-d)}`}</h2>
            <p>Debía haber {formatearPesos(resultado.efectivo_esperado)} en efectivo y se contaron {formatearPesos(resultado.contado)}.</p>
            <ul className="modal__lista">
              {MEDIOS_PAGO.filter((m) => resultado.ventas[m.valor]).map((m) => <li key={m.valor}>{m.etiqueta}: {formatearPesos(resultado.ventas[m.valor])}</li>)}
              <li>Ventas del turno: {formatearPesos(resultado.total_ventas)} ({resultado.cantidad_ventas})</li>
            </ul>
            <div className="modal__botones"><button className="boton boton--principal" type="button" onClick={() => alCerrar(resultado)}>Listo</button></div>
          </div>
        </div>
      </Ventana>
    )
  }

  return (
    <Ventana>
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-cierre">
        <form className="modal entrada" onSubmit={cerrar} noValidate>
          <h2 id="titulo-cierre">Cerrar la caja</h2>
          <p>Cuenta los billetes y monedas que hay en la caja y escribe el total. Nequi, Daviplata, tarjeta y transferencias no se cuentan: ya están en el banco.</p>
          <div className="campo">
            <label htmlFor="contado">Efectivo contado</label>
            <input id="contado" inputMode="numeric" placeholder="Ej: 350000" value={contado}
              onChange={(e) => { setContado(soloDigitos(e.target.value)); setError('') }} autoFocus />
            {contado && <span className="campo__ayuda">{formatearPesos(Number(contado))}</span>}
          </div>
          <div className="campo">
            <label htmlFor="nota">Nota <span className="campo__ayuda">(opcional)</span></label>
            <input id="nota" maxLength={200} placeholder="Ej: faltó cambio para un billete de 50" value={nota} onChange={(e) => setNota(e.target.value)} />
          </div>
          <p className="campo__ayuda">Turno abierto a las {hora(turno.abierto_en)} con {formatearPesos(turno.base)} de base · {turno.cantidad_ventas} ventas.</p>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}
          <div className="modal__botones">
            <button className="boton boton--fantasma" type="button" onClick={alCancelar}>Seguir vendiendo</button>
            <button className="boton boton--principal" type="submit" disabled={ocupado}>{ocupado ? 'Cerrando…' : 'Cerrar caja'}</button>
          </div>
        </form>
      </div>
    </Ventana>
  )
}

// ---------- Turnos anteriores (solo el dueño) ----------
export function HistorialTurnos() {
  const [turnos, setTurnos] = useState(null)
  useEffect(() => { obtenerTurnos().then((d) => setTurnos(d.turnos)).catch(() => setTurnos([])) }, [])
  const cerrados = (turnos ?? []).filter((t) => t.estado === 'cerrado')
  if (!cerrados.length) return null

  return (
    <details className="tarjeta turno-historial">
      <summary>Cierres de caja anteriores ({cerrados.length})</summary>
      <div className="tabla-contenedor">
        <table className="tabla">
          <thead><tr><th>Cierre</th><th>Ventas</th><th>Entradas</th><th>Salidas</th><th>Esperado</th><th>Contado</th><th>Diferencia</th></tr></thead>
          <tbody>
            {cerrados.map((t) => (
              <tr key={t.turno_id}>
                <td>{new Date(t.cerrado_en).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td>{formatearPesos(t.total_ventas)}</td>
                <td>{formatearPesos(t.entradas)}</td>
                <td>{formatearPesos(t.salidas)}</td>
                <td>{formatearPesos(t.efectivo_esperado)}</td>
                <td>{formatearPesos(t.contado)}</td>
                <td className={t.diferencia < 0 ? 'tono-rojo' : t.diferencia > 0 ? 'tono-naranja' : ''}>
                  {t.diferencia === 0 ? 'Cuadró' : formatearPesos(t.diferencia)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
