// =====================================================================
// MiNegocio.jsx · Datos del negocio (solo administrador)
// ---------------------------------------------------------------------
// Nombre, tipo, sedes, horario, domicilio y formas de pago.
// Son los MISMOS datos que usa el asistente de WhatsApp (GET/PUT /negocio):
// si cambias el horario aquí, el asistente responde con el horario nuevo.
// El tono y las preguntas frecuentes se ajustan en Asistente.
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconDeviceFloppy } from '@tabler/icons-react'
import { guardarNegocio, obtenerNegocio } from '../api'
import { useAviso } from '../diseno/Avisos'

export default function MiNegocio() {
  const avisar = useAviso()
  const [datos, setDatos] = useState(null)
  const [errores, setErrores] = useState({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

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
          {datos.es_ejemplo && <p className="aviso aviso--info">Son datos de ejemplo. Cámbialos por los de tu negocio y guarda.</p>}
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
            <p className="aviso aviso--info">Con varias sedes, las acciones y los reportes se podrán ver por sede. En esta demo los datos son de una sola sede.</p>
          )}
          <p className="campo__ayuda">El tono y las preguntas frecuentes se ajustan en <Link to="/app/asistente">Asistente → Respuestas automáticas</Link>.</p>
          <button className="boton boton--principal" type="submit" disabled={guardando}>
            <IconDeviceFloppy size={18} stroke={1.75} aria-hidden="true" /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      )}
    </>
  )
}
