// =====================================================================
// FormularioPqr.jsx · El formulario de PQR (lo usan la app y la página pública)
// ---------------------------------------------------------------------
// 1. Tipo (petición, queja, reclamo, sugerencia, falla técnica) y dónde pasó
// 2. Descripción
// 3. Captura de pantalla opcional: elegir archivo o pegar con Ctrl + V (máx. 2 MB)
// 4. Si es PÚBLICO (visitante sin cuenta): nombre, correo y aceptar la política de datos
// Al enviar muestra el RADICADO y la fecha límite de respuesta.
// =====================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { IconCircleCheck, IconPhoto, IconSend, IconX } from '@tabler/icons-react'
import { enviarPqr, enviarPqrPublica } from '../../api'

export const TIPOS_PQR = [
  { valor: 'falla', etiqueta: 'Falla técnica (algo no funciona)' },
  { valor: 'peticion', etiqueta: 'Petición (necesito algo)' },
  { valor: 'queja', etiqueta: 'Queja (algo me molestó)' },
  { valor: 'reclamo', etiqueta: 'Reclamo (algo salió mal y pido solución)' },
  { valor: 'sugerencia', etiqueta: 'Sugerencia (una idea para mejorar)' },
]
export const MODULOS_PQR = [
  { valor: 'caja', etiqueta: 'Caja' }, { valor: 'acciones', etiqueta: 'Acciones de hoy' },
  { valor: 'asistente', etiqueta: 'Asistente / Telegram' }, { valor: 'clientes', etiqueta: 'Clientes' },
  { valor: 'inventario', etiqueta: 'Inventario' }, { valor: 'productos', etiqueta: 'Productos' },
  { valor: 'cargar_datos', etiqueta: 'Cargar datos' }, { valor: 'conectar_caja', etiqueta: 'Conectar mi caja' },
  { valor: 'mi_negocio', etiqueta: 'Mi negocio' }, { valor: 'equipo', etiqueta: 'Equipo' },
  { valor: 'inicio', etiqueta: 'Inicio de la app' }, { valor: 'entrar', etiqueta: 'Entrar / contraseña' },
  { valor: 'pagina_publica', etiqueta: 'Página de inicio pública' }, { valor: 'otro', etiqueta: 'Otro' },
]
const MAXIMO_BYTES = 2 * 1024 * 1024

const fechaBonita = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

export default function FormularioPqr({ publico = false, moduloInicial = '', alEnviar }) {
  const vacio = { tipo: '', modulo: moduloInicial, descripcion: '', nombre: '', correo: '', acepta_terminos: false, sitio_web: '' }
  const [datos, setDatos] = useState(vacio)
  const [captura, setCaptura] = useState(null) // { nombre, vista, base64 }
  const [errores, setErrores] = useState({})
  const [ocupado, setOcupado] = useState(false)
  const [enviada, setEnviada] = useState(null)

  const cambiar = (campo) => (e) => {
    setDatos({ ...datos, [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
    setErrores({ ...errores, [campo]: undefined })
  }

  // 3. Leer la imagen (archivo o pegada) y pasarla a base64
  function tomarImagen(archivo) {
    if (!archivo) return
    if (!/^image\/(png|jpeg|webp)$/.test(archivo.type)) return setErrores({ ...errores, captura: 'La captura debe ser PNG, JPG o WEBP' })
    if (archivo.size > MAXIMO_BYTES) return setErrores({ ...errores, captura: 'La captura pesa más de 2 MB' })
    const lector = new FileReader()
    lector.onload = () => {
      const vista = String(lector.result)
      setCaptura({ nombre: archivo.name || 'captura pegada', vista, base64: vista.split(',')[1] })
      setErrores({ ...errores, captura: undefined })
    }
    lector.readAsDataURL(archivo)
  }
  function pegar(evento) {
    const imagen = [...(evento.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))
    if (imagen) { evento.preventDefault(); tomarImagen(imagen.getAsFile()) }
  }

  function validar() {
    const nuevos = {}
    if (!datos.tipo) nuevos.tipo = 'Elige el tipo'
    if (!datos.modulo) nuevos.modulo = 'Elige dónde pasó'
    if (datos.descripcion.trim().length < 15) nuevos.descripcion = 'Cuéntanos qué pasó (mínimo 15 letras)'
    if (publico) {
      if (datos.nombre.trim().length < 2) nuevos.nombre = 'Escribe tu nombre'
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(datos.correo.trim())) nuevos.correo = 'Escribe un correo válido: con él consultas tu PQR'
      if (!datos.acepta_terminos) nuevos.acepta_terminos = 'Debes aceptar la política de tratamiento de datos'
    }
    return nuevos
  }

  async function enviar(evento) {
    evento.preventDefault()
    const nuevos = validar()
    if (Object.keys(nuevos).length) return setErrores(nuevos)
    setOcupado(true)
    try {
      const cuerpo = { tipo: datos.tipo, modulo: datos.modulo, descripcion: datos.descripcion, ...(captura ? { captura: { base64: captura.base64 } } : {}) }
      const respuesta = publico
        ? await enviarPqrPublica({ ...cuerpo, nombre: datos.nombre, correo: datos.correo, acepta_terminos: datos.acepta_terminos, sitio_web: datos.sitio_web })
        : await enviarPqr(cuerpo)
      setEnviada(respuesta)
      alEnviar?.(respuesta)
    } catch (e) {
      setErrores({ ...(e.errores ?? {}), general: e.message })
    } finally {
      setOcupado(false)
    }
  }

  // Después de enviar: el radicado (con esto se hace seguimiento)
  if (enviada) {
    return (
      <div className="pqr-enviada entrada" role="status">
        <IconCircleCheck size={36} stroke={1.5} aria-hidden="true" />
        <h2>Recibimos tu {TIPOS_PQR.find((t) => t.valor === enviada.tipo)?.etiqueta.split(' (')[0].toLowerCase() ?? 'PQR'}</h2>
        <p>Tu número de radicado es</p>
        <p className="pqr-radicado">{enviada.radicado}</p>
        <p>Te respondemos a más tardar el <strong>{fechaBonita(enviada.fecha_limite)}</strong> (15 días hábiles).
          {publico ? ' Guarda el radicado: con él y tu correo consultas la respuesta aquí mismo.' : ' Verás la respuesta en "Mis PQR".'}</p>
        {enviada.modo_demo && <p className="aviso aviso--info">{enviada.aviso}</p>}
        <button className="boton" type="button" onClick={() => { setEnviada(null); setDatos(vacio); setCaptura(null) }}>Enviar otra</button>
      </div>
    )
  }

  const error = (campo) => errores[campo] && <span className="campo__error">{errores[campo]}</span>
  return (
    <form className="pqr-formulario" onSubmit={enviar} onPaste={pegar} noValidate>
      {publico && (
        <div className="pqr-fila">
          <div className="campo"><label htmlFor="pqr-nombre">Tu nombre</label>
            <input id="pqr-nombre" autoComplete="name" value={datos.nombre} onChange={cambiar('nombre')} aria-invalid={Boolean(errores.nombre)} />{error('nombre')}</div>
          <div className="campo"><label htmlFor="pqr-correo">Tu correo</label>
            <input id="pqr-correo" type="email" autoComplete="email" placeholder="tu@correo.com" value={datos.correo} onChange={cambiar('correo')} aria-invalid={Boolean(errores.correo)} />{error('correo')}</div>
        </div>
      )}
      <div className="pqr-fila">
        <div className="campo"><label htmlFor="pqr-tipo">¿Qué quieres reportar?</label>
          <select id="pqr-tipo" value={datos.tipo} onChange={cambiar('tipo')} aria-invalid={Boolean(errores.tipo)}>
            <option value="">Elige una opción</option>
            {TIPOS_PQR.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
          </select>{error('tipo')}</div>
        <div className="campo"><label htmlFor="pqr-modulo">¿Dónde pasó?</label>
          <select id="pqr-modulo" value={datos.modulo} onChange={cambiar('modulo')} aria-invalid={Boolean(errores.modulo)}>
            <option value="">Elige una opción</option>
            {MODULOS_PQR.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
          </select>{error('modulo')}</div>
      </div>
      <div className="campo"><label htmlFor="pqr-descripcion">Cuéntanos qué pasó</label>
        <textarea id="pqr-descripcion" rows={5} maxLength={2000} value={datos.descripcion} onChange={cambiar('descripcion')} aria-invalid={Boolean(errores.descripcion)}
          placeholder="Ej: Al cerrar la caja me sale un error y no deja guardar. Pasó hoy a las 7 p. m. desde el celular." />
        <span className="campo__ayuda">Entre más detalles (qué hiciste, qué esperabas, qué pasó), más rápido lo resolvemos.</span>
        {error('descripcion')}</div>

      {/* 3. Captura opcional */}
      <div className="campo">
        <span className="pqr-etiqueta">Captura de pantalla <span className="campo__ayuda">(opcional · también puedes pegarla con Ctrl + V)</span></span>
        {captura ? (
          <div className="pqr-captura">
            <img src={captura.vista} alt="Vista previa de la captura" />
            <span>{captura.nombre}</span>
            <button type="button" className="boton-icono" aria-label="Quitar la captura" onClick={() => setCaptura(null)}><IconX size={16} stroke={1.75} /></button>
          </div>
        ) : (
          <label className="boton pqr-adjuntar">
            <IconPhoto size={18} stroke={1.75} aria-hidden="true" /> Adjuntar captura
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => tomarImagen(e.target.files[0])} />
          </label>
        )}
        {error('captura')}
      </div>

      {publico && (
        <>
          {/* Campo trampa invisible: una persona no lo ve, un robot lo llena */}
          <input className="sr-only" tabIndex={-1} autoComplete="off" aria-hidden="true" value={datos.sitio_web} onChange={cambiar('sitio_web')} name="sitio_web" />
          <label className="casilla">
            <input type="checkbox" checked={datos.acepta_terminos} onChange={cambiar('acepta_terminos')} />
            <span>Autorizo el tratamiento de mis datos para atender esta PQR, según la <Link to="/privacidad">política de datos</Link>.</span>
          </label>
          {error('acepta_terminos')}
        </>
      )}

      {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
      <button className="boton boton--principal" type="submit" disabled={ocupado}>
        <IconSend size={18} stroke={1.75} aria-hidden="true" /> {ocupado ? 'Enviando…' : 'Enviar PQR'}
      </button>
    </form>
  )
}
