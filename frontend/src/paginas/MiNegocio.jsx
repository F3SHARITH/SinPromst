// =====================================================================
// MiNegocio.jsx · Datos del negocio (solo administrador)
// ---------------------------------------------------------------------
// Nombre, tipo, sedes, horario, domicilio y formas de pago.
// Son los MISMOS datos que usa el asistente de WhatsApp (GET/PUT /negocio):
// si cambias el horario aquí, el asistente responde con el horario nuevo.
// El tono y las preguntas frecuentes se ajustan en Asistente.
// Abajo, la "zona de peligro": Borrar mis datos (derecho de supresión, Ley 1581),
// con doble confirmación: hay que escribir el nombre exacto del negocio.
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconDeviceFloppy, IconTrash } from '@tabler/icons-react'
import { borrarMisDatos, guardarNegocio, obtenerNegocio } from '../api'
import { useAviso } from '../diseno/Avisos'

export default function MiNegocio() {
  const avisar = useAviso()
  const [datos, setDatos] = useState(null)
  const [errores, setErrores] = useState({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [confirmacion, setConfirmacion] = useState('')
  const [borrando, setBorrando] = useState(false)

  useEffect(() => {
    obtenerNegocio().then(setDatos).catch((e) => setError(e.message))
  }, [])

  const cambiar = (campo) => (e) => {
    setDatos({ ...datos, [campo]: e.target.value })
    setErrores({ ...errores, [campo]: undefined })
  }

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    try {
      const guardado = await guardarNegocio({ ...datos, sedes: Number(datos.sedes) })
      setDatos(guardado)
      setErrores({})
      avisar(guardado.modo_demo ? guardado.aviso : 'Datos del negocio guardados.')
    } catch (e) {
      setErrores(e.errores ?? {})
      avisar(e.message)
    } finally {
      setGuardando(false)
    }
  }

  async function borrar(evento) {
    evento.preventDefault()
    if (!window.confirm('Esto borra para siempre tus productos, clientes, ventas y la configuración del negocio. ¿Seguro?')) return
    setBorrando(true)
    try {
      const respuesta = await borrarMisDatos(confirmacion)
      avisar(`Listo: se borraron ${respuesta.archivos} archivos y ${respuesta.registros} registros de tu negocio.`)
      setConfirmacion('')
      obtenerNegocio().then(setDatos).catch(() => {})
    } catch (e) {
      avisar(e.message)
    } finally {
      setBorrando(false)
    }
  }

  const campo = (nombre, etiqueta, entrada) => (
    <div className="campo">
      <label htmlFor={`neg-${nombre}`}>{etiqueta}</label>
      {entrada}
      {errores[nombre] && <span className="campo__error">{errores[nombre]}</span>}
    </div>
  )

  return (
    <>
      <h1 className="pagina__titulo">Mi negocio</h1>
      <p className="pagina__bajada">Estos datos los usa el asistente para responder a tus clientes.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {!datos && !error && <div className="esqueleto" style={{ height: 420, borderRadius: 16 }} />}

      {datos && (
        <form className="tarjeta negocio-formulario entrada" onSubmit={guardar} noValidate>
          {datos.es_ejemplo && <p className="aviso aviso--info">Son datos de ejemplo de la tienda de demo.</p>}
          {!datos.configurado && <p className="aviso aviso--info">Completa estos datos: mientras no los guardes, el asistente no responde solo (pasa todo a una persona).</p>}
          <div className="negocio-fila">
            {campo('nombre', 'Nombre del negocio', <input id="neg-nombre" value={datos.nombre} onChange={cambiar('nombre')} />)}
            {campo('tipo', 'Tipo', (
              <select id="neg-tipo" value={datos.tipo} onChange={cambiar('tipo')}>
                <option value="tienda">Tienda de barrio</option>
                <option value="minimercado">Minimercado</option>
                <option value="cadena">Cadena con varias sedes</option>
                <option value="otro">Otro</option>
              </select>
            ))}
            {campo('sedes', 'Sedes', <input id="neg-sedes" type="number" min="1" max="500" value={datos.sedes} onChange={cambiar('sedes')} />)}
          </div>
          {campo('horario', 'Horario', <input id="neg-horario" value={datos.horario} onChange={cambiar('horario')} />)}
          {campo('domicilio', 'Domicilio', <textarea id="neg-domicilio" rows="2" value={datos.domicilio} onChange={cambiar('domicilio')} />)}
          {campo('pagos', 'Formas de pago', <input id="neg-pagos" value={datos.pagos} onChange={cambiar('pagos')} />)}
          {Number(datos.sedes) > 1 && (
            <p className="aviso aviso--info">Por ahora las acciones y los reportes suman todas las sedes. Verlos por sede es el siguiente paso.</p>
          )}
          <p className="campo__ayuda">El tono y las preguntas frecuentes se ajustan en <Link to="/app/asistente">Asistente → Respuestas automáticas</Link>.</p>
          <button className="boton boton--principal" type="submit" disabled={guardando}>
            <IconDeviceFloppy size={18} stroke={1.75} aria-hidden="true" /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      )}

      {/* Zona de peligro: Borrar mis datos (no aplica a la demo) */}
      {datos && !datos.es_demo && (
        <form className="tarjeta zona-peligro" onSubmit={borrar}>
          <h2>Borrar mis datos</h2>
          <p className="campo__ayuda" style={{ margin: '0 0 12px' }}>
            Borra para siempre los productos, clientes, ventas y la configuración de tu negocio (tu derecho de supresión).
            Tu cuenta y tu equipo siguen activos, y puedes volver a cargar datos cuando quieras.
          </p>
          <div className="campo">
            <label htmlFor="confirmar-borrado">Para confirmar, escribe el nombre del negocio: <strong>{datos.nombre}</strong></label>
            <input id="confirmar-borrado" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="off" />
          </div>
          <button className="boton boton--peligro" type="submit"
            disabled={borrando || confirmacion.trim().toLowerCase() !== String(datos.nombre).toLowerCase()}>
            <IconTrash size={18} stroke={1.75} aria-hidden="true" /> {borrando ? 'Borrando…' : 'Borrar todos mis datos'}
          </button>
        </form>
      )}
    </>
  )
}
