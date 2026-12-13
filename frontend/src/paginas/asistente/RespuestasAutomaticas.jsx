// =====================================================================
// RespuestasAutomaticas.jsx · Lo que el asistente sabe de tu negocio (solo administrador)
// ---------------------------------------------------------------------
// Formulario con vista previa en vivo: horario, domicilio, pagos, tono,
// saludo y hasta 10 preguntas frecuentes propias. Se guarda con PUT /negocio.
// =====================================================================

import { useState } from 'react'
import { IconDeviceFloppy, IconPlus, IconTrash } from '@tabler/icons-react'
import { guardarNegocio } from '../../api'
import { useAviso } from '../../diseno/Avisos'

export default function RespuestasAutomaticas({ negocio, onGuardado }) {
  const avisar = useAviso()
  const [datos, setDatos] = useState(negocio)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)

  const cambiar = (campo) => (e) => {
    setDatos({ ...datos, [campo]: e.target.value })
    setErrores({ ...errores, [campo]: undefined })
  }
  const cambiarPregunta = (indice, campo) => (e) => {
    const lista = datos.preguntas_frecuentes.map((p, i) => (i === indice ? { ...p, [campo]: e.target.value } : p))
    setDatos({ ...datos, preguntas_frecuentes: lista })
  }

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    try {
      const guardado = await guardarNegocio(datos)
      setErrores({})
      onGuardado(guardado)
      avisar(guardado.modo_demo ? guardado.aviso : 'Listo. El asistente ya usa estos datos.')
    } catch (e) {
      setErrores(e.errores ?? {})
      avisar(e.message)
    } finally {
      setGuardando(false)
    }
  }

  const campo = (nombre, etiqueta, entrada, ayuda) => (
    <div className="campo">
      <label htmlFor={`cfg-${nombre}`}>{etiqueta}</label>
      {entrada}
      {ayuda && <span className="campo__ayuda">{ayuda}</span>}
      {errores[nombre] && <span className="campo__error">{errores[nombre]}</span>}
    </div>
  )

  return (
    <div className="config">
      <form className="tarjeta config__formulario" onSubmit={guardar} noValidate>
        {negocio.es_ejemplo && <p className="aviso aviso--info">Estos datos son de ejemplo. Ajústalos y guarda para que el asistente use los de tu negocio.</p>}
        {campo('horario', 'Horario', <input id="cfg-horario" value={datos.horario} onChange={cambiar('horario')} />)}
        {campo('domicilio', 'Domicilio', <textarea id="cfg-domicilio" rows="2" value={datos.domicilio} onChange={cambiar('domicilio')} />, 'Si hay cifras (por ejemplo, desde $30.000), el asistente solo podrá usar esas.')}
        {campo('pagos', 'Formas de pago', <input id="cfg-pagos" value={datos.pagos} onChange={cambiar('pagos')} />)}
        {campo('bienvenida', 'Saludo', <input id="cfg-bienvenida" value={datos.bienvenida} onChange={cambiar('bienvenida')} />)}

        <fieldset className="tono">
          <legend>Tono de las respuestas</legend>
          {[['cercano', 'Cercano (tú)'], ['formal', 'Formal (usted)']].map(([valor, etiqueta]) => (
            <label key={valor} className={`tono__opcion${datos.tono === valor ? ' activo' : ''}`}>
              <input type="radio" name="tono" value={valor} checked={datos.tono === valor} onChange={cambiar('tono')} /> {etiqueta}
            </label>
          ))}
        </fieldset>

        <div className="frecuentes">
          <p className="frecuentes__titulo">Preguntas frecuentes propias ({datos.preguntas_frecuentes.length}/10)</p>
          {datos.preguntas_frecuentes.map((p, i) => (
            <div key={i} className="frecuentes__fila">
              <input aria-label={`Pregunta ${i + 1}`} placeholder="¿Fían?" value={p.pregunta} onChange={cambiarPregunta(i, 'pregunta')} />
              <input aria-label={`Respuesta ${i + 1}`} placeholder="Por ahora solo de contado" value={p.respuesta} onChange={cambiarPregunta(i, 'respuesta')} />
              <button className="boton boton--fantasma" type="button" aria-label={`Quitar la pregunta ${i + 1}`}
                onClick={() => setDatos({ ...datos, preguntas_frecuentes: datos.preguntas_frecuentes.filter((_, j) => j !== i) })}>
                <IconTrash size={18} stroke={1.75} />
              </button>
            </div>
          ))}
          {datos.preguntas_frecuentes.length < 10 && (
            <button className="boton" type="button"
              onClick={() => setDatos({ ...datos, preguntas_frecuentes: [...datos.preguntas_frecuentes, { pregunta: '', respuesta: '' }] })}>
              <IconPlus size={18} stroke={1.75} aria-hidden="true" /> Agregar pregunta
            </button>
          )}
        </div>

        <button className="boton boton--principal" type="submit" disabled={guardando}>
          <IconDeviceFloppy size={18} stroke={1.75} aria-hidden="true" /> {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>

      {/* Vista previa en vivo: así le llegaría al cliente */}
      <aside className="config__vista" aria-label="Vista previa">
        <p className="config__vista-titulo">Así le llega a tu cliente</p>
        <div className="telefono__chat telefono__chat--previa">
          <p className="burbuja burbuja--cliente">¿Hacen domicilio?</p>
          <p className="burbuja burbuja--negocio">{datos.bienvenida} {datos.domicilio}</p>
          <p className="burbuja burbuja--cliente">¿Cómo puedo pagar?</p>
          <p className="burbuja burbuja--negocio">{datos.tono === 'formal' ? 'Puede pagar con' : 'Puedes pagar con'} {datos.pagos.charAt(0).toLowerCase() + datos.pagos.slice(1)}.</p>
        </div>
        <p className="campo__ayuda">Es una vista aproximada: la IA redacta cada respuesta con estos datos.</p>
      </aside>
    </div>
  )
}
