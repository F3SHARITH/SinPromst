import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { IconDeviceFloppy, IconPlus, IconTrash } from '@tabler/icons-react'
import { guardarNegocio } from '../../api'
import { useAviso } from '../../diseno/Avisos'

function formularioDesde(negocio) {
  const { direccion, como_llegar, horario, pagos, domicilio, bienvenida, tono } = negocio
  return {
    direccion, como_llegar, horario, pagos, domicilio, bienvenida, tono,
    temas_prohibidos: (negocio.temas_prohibidos ?? []).join('\n'),
    respuestas_personalizadas: negocio.respuestas_personalizadas ?? [],
    preguntas_frecuentes: negocio.preguntas_frecuentes ?? [],
  }
}

function CamposPreguntas({ id, nombre, preguntas, limite, maxRespuesta, error, alCambiar, etiquetaAgregar = 'Agregar pregunta' }) {
  return (
    <div className="frecuentes" role="group" aria-label={nombre} aria-describedby={error ? `${id}-error` : undefined}>
      <p className="campo__ayuda frecuentes__titulo">{preguntas.length} de {limite} preguntas</p>
      {preguntas.map((par, i) => (
        <div key={i} className="frecuentes__fila">
          <input aria-label={`${nombre}, pregunta ${i + 1}`} placeholder="Pregunta" maxLength={150} value={par.pregunta}
            onChange={(e) => alCambiar(preguntas.map((p, j) => j === i ? { ...p, pregunta: e.target.value } : p))} />
          <textarea aria-label={`${nombre}, respuesta ${i + 1}`} placeholder="Respuesta" rows={2} maxLength={maxRespuesta} value={par.respuesta}
            onChange={(e) => alCambiar(preguntas.map((p, j) => j === i ? { ...p, respuesta: e.target.value } : p))} />
          <button className="boton boton--fantasma" type="button" aria-label={`Quitar la pregunta ${i + 1} de ${nombre}`}
            onClick={() => alCambiar(preguntas.filter((_, j) => j !== i))}>
            <IconTrash size={18} stroke={1.75} aria-hidden="true" />
          </button>
        </div>
      ))}
      {error && <p className="campo__error" id={`${id}-error`} role="alert">{error}</p>}
      <button className="boton" type="button" disabled={preguntas.length >= limite}
        onClick={() => alCambiar([...preguntas, { pregunta: '', respuesta: '' }])}>
        <IconPlus size={18} stroke={1.75} aria-hidden="true" /> {etiquetaAgregar}
      </button>
    </div>
  )
}

export default function RespuestasAutomaticas({ negocio, onGuardado }) {
  const avisar = useAviso()
  const [datos, setDatos] = useState(() => formularioDesde(negocio))
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [guardando, setGuardando] = useState(false)
  const anteriores = useRef(null)

  useEffect(() => {
    if (errores.preguntas_frecuentes && anteriores.current) anteriores.current.open = true
  }, [errores.preguntas_frecuentes])

  function cambiar(campo, valor) {
    setDatos((actual) => ({ ...actual, [campo]: valor }))
    setErrores((actual) => ({ ...actual, [campo]: undefined }))
  }

  async function guardar(evento) {
    evento.preventDefault()
    setErrorGeneral('')

    const pendientes = Object.fromEntries(['respuestas_personalizadas', 'preguntas_frecuentes']
      .filter((campo) => datos[campo].some(({ pregunta, respuesta }) => Boolean(pregunta.trim()) !== Boolean(respuesta.trim())))
      .map((campo) => [campo, 'Completa la pregunta y su respuesta o quita esa fila.']))
    setErrores(pendientes)
    if (Object.keys(pendientes).length) return

    setGuardando(true)
    try {
      const { nombre, tipo, sedes } = negocio
      const guardado = await guardarNegocio({
        ...datos, nombre, tipo, sedes,
        temas_prohibidos: datos.temas_prohibidos.split(/\r?\n/).map((tema) => tema.trim()).filter(Boolean),
      })
      setDatos(formularioDesde(guardado))
      onGuardado(guardado)
      avisar(guardado.modo_demo ? guardado.aviso : 'Listo. El asistente ya usa estos datos.')
    } catch (e) {
      setErrores(e.errores ?? {})
      setErrorGeneral(e instanceof TypeError ? 'No pudimos guardar los cambios. Intenta de nuevo.' : e.message)
    } finally {
      setGuardando(false)
    }
  }

  const campo = (nombre, etiqueta, { filas, maxLength, ayuda } = {}) => {
    const id = `cfg-${nombre}`
    const atributos = {
      id, maxLength, value: datos[nombre] ?? '',
      onChange: (e) => cambiar(nombre, e.target.value),
      'aria-invalid': Boolean(errores[nombre]),
      'aria-describedby': [ayuda && `${id}-ayuda`, errores[nombre] && `${id}-error`].filter(Boolean).join(' ') || undefined,
    }
    return (
      <div className="campo">
        <label htmlFor={id}>{etiqueta}</label>
        {filas ? <textarea {...atributos} rows={filas} /> : <input {...atributos} />}
        {ayuda && <span className="campo__ayuda" id={`${id}-ayuda`}>{ayuda}</span>}
        {errores[nombre] && <span className="campo__error" id={`${id}-error`} role="alert">{errores[nombre]}</span>}
      </div>
    )
  }

  const otrosErrores = Object.entries(errores).filter(([nombre, mensaje]) => mensaje && !Object.hasOwn(datos, nombre))
  const pagos = datos.pagos?.trim()

  return (
    <div className="config">
      <form className="tarjeta config__formulario" onSubmit={guardar} noValidate>
        {negocio.es_ejemplo && <p className="aviso aviso--info">Estos datos son de ejemplo. Ajústalos y guarda para que el asistente use los de tu negocio.</p>}
        <fieldset className="config__campos" disabled={guardando}>
          <div className="config__seccion">
            <h2>Dónde estamos</h2>
            {campo('direccion', 'Dirección', { maxLength: 200 })}
            {campo('como_llegar', 'Cómo llegar', { filas: 2, maxLength: 300 })}
          </div>
          <div className="config__seccion">
            <h2>Horario</h2>
            {campo('horario', 'Horario de atención', { maxLength: 200 })}
          </div>
          <div className="config__seccion">
            <h2>Pagos</h2>
            {campo('pagos', 'Formas de pago', { maxLength: 200 })}
          </div>
          <div className="config__seccion">
            <h2>Domicilios</h2>
            {campo('domicilio', 'Cómo funcionan los domicilios', { filas: 2, maxLength: 300 })}
          </div>
          <div className="config__seccion">
            <h2>Preguntas repetidas</h2>
            <CamposPreguntas id="cfg-personalizadas" nombre="Preguntas repetidas" preguntas={datos.respuestas_personalizadas} limite={20} maxRespuesta={500}
              error={errores.respuestas_personalizadas} alCambiar={(lista) => cambiar('respuestas_personalizadas', lista)} />
            {(negocio.preguntas_frecuentes?.length > 0 || errores.preguntas_frecuentes) && (
              <details ref={anteriores}>
                <summary>Preguntas frecuentes anteriores</summary>
                <CamposPreguntas id="cfg-frecuentes" nombre="Preguntas anteriores" preguntas={datos.preguntas_frecuentes} limite={10} maxRespuesta={300}
                  etiquetaAgregar="Agregar pregunta frecuente" error={errores.preguntas_frecuentes}
                  alCambiar={(lista) => cambiar('preguntas_frecuentes', lista)} />
              </details>
            )}
          </div>
          <div className="config__seccion">
            <h2>Lo que el asistente NO responde</h2>
            {campo('temas_prohibidos', 'Temas que atiende una persona', {
              filas: 4, ayuda: 'Escribe un tema por línea. Puedes agregar hasta 10 temas de 100 caracteres cada uno.',
            })}
          </div>
          <div className="config__seccion">
            <h2>Saludo y tono</h2>
            {campo('bienvenida', 'Saludo', { maxLength: 200 })}
            <fieldset className="tono" aria-describedby={errores.tono ? 'cfg-tono-error' : undefined}>
              <legend>Tono de las respuestas</legend>
              {[['cercano', 'Cercano (tú)'], ['formal', 'Formal (usted)']].map(([valor, etiqueta]) => (
                <label key={valor} className={`tono__opcion${datos.tono === valor ? ' activo' : ''}`}>
                  <input type="radio" name="tono" value={valor} checked={datos.tono === valor} onChange={() => cambiar('tono', valor)} /> {etiqueta}
                </label>
              ))}
            </fieldset>
            {errores.tono && <span className="campo__error" id="cfg-tono-error" role="alert">{errores.tono}</span>}
          </div>
        </fieldset>

        {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}
        {otrosErrores.length > 0 && (
          <div className="aviso aviso--error" role="alert">
            <ul>{otrosErrores.map(([campo, mensaje]) => <li key={campo}>{mensaje}</li>)}</ul>
            {otrosErrores.some(([campo]) => ['nombre', 'tipo', 'sedes'].includes(campo)) && <Link to="/app/negocio">Revisar datos de mi negocio</Link>}
          </div>
        )}
        <button className="boton boton--principal" type="submit" disabled={guardando}>
          <IconDeviceFloppy size={18} stroke={1.75} aria-hidden="true" /> {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>

      <aside className="config__vista" aria-label="Vista previa">
        <p className="config__vista-titulo">Así le llega a tu cliente</p>
        <div className="telefono__chat telefono__chat--previa">
          <p className="burbuja burbuja--cliente">¿Hacen domicilio?</p>
          <p className="burbuja burbuja--negocio">{datos.bienvenida} {datos.domicilio || 'Aún no has configurado los domicilios.'}</p>
          <p className="burbuja burbuja--cliente">¿Cómo puedo pagar?</p>
          <p className="burbuja burbuja--negocio">
            {pagos ? `${datos.tono === 'formal' ? 'Puede pagar con' : 'Puedes pagar con'} ${pagos.charAt(0).toLowerCase() + pagos.slice(1)}.` : 'Aún no has configurado las formas de pago.'}
          </p>
        </div>
        <p className="campo__ayuda">Es una vista aproximada. La IA redacta cada respuesta con estos datos.</p>
      </aside>
    </div>
  )
}
