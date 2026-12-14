// =====================================================================
// FormularioSolicitud.jsx · "Crea tu negocio" (registro propio con entrada inmediata)
// ---------------------------------------------------------------------
// Paso 1 · DATOS: la persona escribe sus datos, los del negocio y su contraseña.
//          Se valida en el navegador (errores al lado de cada campo) y debe aceptar
//          los términos y la política de datos (Ley 1581 de 2012).
//          Cognito crea la cuenta (SignUp) y manda un CÓDIGO de 6 dígitos al correo.
// Paso 2 · CÓDIGO: lo escribe aquí mismo (ConfirmSignUp): así comprobamos que el correo es suyo.
//          Entra con su contraseña y POST /negocio/registrar crea su negocio si cumple los
//          requisitos (correo verificado, celular, ciudad y dirección).
// Paso 3 · LISTO: si se creó, su sesión se renueva (para traer el rol de dueño) y entra a la app.
//          Si quedó en revisión, se le explica qué sigue.
// =====================================================================

import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { IconArrowRight, IconCircleCheck, IconEye, IconEyeOff, IconMailCheck, IconSend } from '@tabler/icons-react'
import { registrarNegocio } from '../../api'
import { confirmarCuenta, reenviarCodigo, registrarCuenta } from '../../sesion/cognito'
import { useSesion } from '../../sesion/SesionContexto'

const VACIO = {
  nombre: '', correo: '', clave: '', repetida: '', negocio: '', tipo: '', sedes: '1',
  celular: '', ciudad: '', direccion: '', mensaje: '', acepta_terminos: false,
}

// Sugerencias de ciudad (se puede escribir cualquier otra: municipio, corregimiento…)
const CIUDADES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga', 'Cúcuta', 'Pereira', 'Manizales',
  'Ibagué', 'Santa Marta', 'Villavicencio', 'Pasto', 'Montería', 'Neiva', 'Armenia', 'Valledupar', 'Popayán', 'Sincelejo', 'Tunja']

// Errores de escritura frecuentes en los dominios de correo más usados en Colombia
const DOMINIOS_CORREGIDOS = {
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com', 'gamil.com': 'gmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'outlok.com': 'outlook.com', 'yaho.com': 'yahoo.com',
}

// Devuelve el mensaje de error del correo, o "" si está bien
function revisarCorreo(texto) {
  const correo = texto.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(correo) || correo.includes('..')) return 'Escribe un correo válido, por ejemplo ana@gmail.com'
  const dominio = correo.split('@')[1]
  if (DOMINIOS_CORREGIDOS[dominio]) return `¿Quisiste decir ${correo.split('@')[0]}@${DOMINIOS_CORREGIDOS[dominio]}?`
  return ''
}

// Las reglas de contraseña de Cognito, para avisar ANTES de enviar
function revisarClave(clave) {
  if (clave.length < 8) return 'Mínimo 8 caracteres'
  if (!/[A-Z]/.test(clave) || !/[a-z]/.test(clave)) return 'Usa mayúsculas y minúsculas'
  if (!/\d/.test(clave)) return 'Incluye al menos un número'
  if (!/[^A-Za-z0-9]/.test(clave)) return 'Incluye al menos un símbolo (por ejemplo ! o #)'
  return ''
}

function validar(datos, completar = false) {
  const errores = {}
  if (datos.nombre.trim().length < 2) errores.nombre = 'Escribe tu nombre'
  if (!completar) {
    const problemaCorreo = revisarCorreo(datos.correo)
    if (problemaCorreo) errores.correo = problemaCorreo
    const problemaClave = revisarClave(datos.clave)
    if (problemaClave) errores.clave = problemaClave
    else if (datos.clave !== datos.repetida) errores.repetida = 'Las dos contraseñas no coinciden'
  }
  if (datos.negocio.trim().length < 2) errores.negocio = 'Escribe el nombre de tu negocio'
  if (!datos.tipo) errores.tipo = 'Elige el tipo de negocio'
  const sedes = Number(datos.sedes)
  if (!Number.isInteger(sedes) || sedes < 1 || sedes > 500) errores.sedes = 'Las sedes van de 1 a 500'
  const celular = datos.celular.replace(/[\s()-]/g, '').replace(/^\+?57/, '')
  if (!/^3\d{9}$/.test(celular)) errores.celular = 'Celular de 10 dígitos que empiece por 3'
  if (datos.ciudad.trim().length < 3) errores.ciudad = 'Escribe la ciudad o municipio'
  if (datos.direccion.trim().length < 5) errores.direccion = 'Escribe la dirección del negocio'
  if (!datos.acepta_terminos) errores.acepta_terminos = 'Debes aceptar los términos y la política de datos'
  return errores
}

// Los datos del negocio se guardan en esta pestaña (SIN la contraseña) por si la persona tiene que
// entrar de otra forma y terminar después: así no los escribe dos veces.
const CLAVE_PENDIENTE = 'vendemas:negocio-pendiente'
function datosGuardados() {
  try { return { ...VACIO, ...JSON.parse(sessionStorage.getItem(CLAVE_PENDIENTE) ?? '{}'), clave: '', repetida: '' } } catch { return VACIO }
}

// completar = true: la persona YA tiene cuenta y entró, pero aún no tiene negocio
// (por ejemplo, un registro que quedó a medias). Solo se piden los datos del negocio.
export default function FormularioSolicitud({ completar = false }) {
  const { entrar, renovarSesion, salir } = useSesion()
  const navegar = useNavigate()
  const [datos, setDatos] = useState(datosGuardados)
  const [errores, setErrores] = useState({})
  const [paso, setPaso] = useState('datos') // "datos" | "codigo" | "clave-distinta" | "revision"
  const [codigo, setCodigo] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')

  const cambiar = (campo) => (evento) => {
    const valor = evento.target.type === 'checkbox' ? evento.target.checked : evento.target.value
    setDatos({ ...datos, [campo]: valor })
    setErrores({ ...errores, [campo]: undefined, general: undefined }) // el error se borra al corregir
  }

  // Paso 1: crear la cuenta en Cognito (le llega el código al correo)
  async function enviarDatos(evento) {
    evento.preventDefault()
    const encontrados = validar(datos, completar)
    if (Object.keys(encontrados).length) return setErrores(encontrados)
    const { clave, repetida, ...sinClave } = datos
    sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(sinClave))
    setOcupado(true)
    try {
      if (completar) return await crearNegocio() // ya tiene cuenta: directo a crear el negocio
      await registrarCuenta(datos.correo, datos.clave, datos.nombre)
      setAviso('')
      setPaso('codigo')
    } catch (error) {
      setErrores({ general: error.message })
    } finally {
      setOcupado(false)
    }
  }

  // Paso 2: confirmar el código, entrar y crear el negocio
  async function enviarCodigo(evento) {
    evento.preventDefault()
    if (!/^\d{6}$/.test(codigo)) return setErrores({ codigo: 'El código tiene 6 números' })
    setOcupado(true)
    setErrores({})
    try {
      await confirmarCuenta(datos.correo, codigo)
      try {
        await entrar(datos.correo, datos.clave)
      } catch (error) {
        // El correo quedó verificado, pero la cuenta se había creado ANTES con otra contraseña
        // (un registro que quedó a medias). Se explica cómo seguir en vez de un error suelto.
        if (/incorrect/i.test(error.message)) return setPaso('clave-distinta')
        throw error
      }
      await crearNegocio()
    } catch (error) {
      setErrores({ general: error.message })
    } finally {
      setOcupado(false)
    }
  }

  // Crear el negocio con la sesión abierta: si cumple los requisitos entra de una vez como dueño
  async function crearNegocio() {
    const respuesta = await registrarNegocio({
      nombre: datos.nombre, negocio: datos.negocio, tipo: datos.tipo, sedes: Number(datos.sedes),
      celular: datos.celular, ciudad: datos.ciudad, direccion: datos.direccion, mensaje: datos.mensaje,
      acepta_terminos: datos.acepta_terminos,
    })
    if (respuesta.estado === 'aprobado') {
      sessionStorage.removeItem(CLAVE_PENDIENTE)
      await renovarSesion() // el token nuevo trae el rol de dueño
      if (completar) window.location.assign('/app') // recarga el perfil con su negocio nuevo
      else navegar('/app', { replace: true, viewTransition: true })
      return
    }
    // Quedó en revisión: se explica qué sigue (desde la portada se cierra la sesión: aún no tiene negocio)
    if (!completar) salir()
    setAviso(respuesta.mensaje)
    setPaso('revision')
  }

  async function pedirOtroCodigo() {
    try {
      await reenviarCodigo(datos.correo)
      setAviso(`Te enviamos otro código a ${datos.correo}.`)
    } catch (error) {
      setErrores({ general: error.message })
    }
  }

  const campo = (nombre, etiqueta, entrada, ayuda) => (
    <div className="campo">
      <label htmlFor={`sol-${nombre}`}>{etiqueta}</label>
      {entrada}
      {ayuda && <span className="campo__ayuda">{ayuda}</span>}
      {errores[nombre] && <span className="campo__error">{errores[nombre]}</span>}
    </div>
  )

  // Paso 3 (si no entró sola): en revisión
  if (paso === 'revision') {
    return (
      <div className="solicitud solicitud--lista entrada" role="status">
        <IconCircleCheck size={40} stroke={1.5} aria-hidden="true" />
        <h3>Recibimos tu negocio</h3>
        <p>{aviso}</p>
      </div>
    )
  }

  // El correo quedó verificado, pero la cuenta ya existía con otra contraseña
  if (paso === 'clave-distinta') {
    return (
      <div className="solicitud solicitud--lista entrada" role="status">
        <IconMailCheck size={40} stroke={1.5} aria-hidden="true" />
        <h3>Tu correo quedó verificado</h3>
        <p>
          Ya habías empezado un registro con <strong>{datos.correo}</strong> usando otra contraseña. Entra con esa
          contraseña o crea una nueva en <strong>«¿Olvidaste tu contraseña?»</strong>. Al entrar terminas de crear
          tu negocio: tus datos quedan guardados.
        </p>
        <Link className="boton boton--principal" to="/entrar">Ir a entrar <IconArrowRight size={18} stroke={1.75} aria-hidden="true" /></Link>
      </div>
    )
  }

  // Paso 2: el código del correo
  if (paso === 'codigo') {
    return (
      <form className="solicitud entrada" onSubmit={enviarCodigo} noValidate>
        <div className="solicitud__codigo-cabeza">
          <IconMailCheck size={36} stroke={1.5} aria-hidden="true" />
          <h3>Revisa tu correo</h3>
          <p>Te enviamos un código de 6 dígitos a <strong>{datos.correo}</strong>. Escríbelo para entrar a {datos.negocio}.</p>
        </div>
        {campo('codigo', 'Código del correo', (
          <input id="sol-codigo" className="solicitud__codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            placeholder="123456" value={codigo} autoFocus
            onChange={(e) => { setCodigo(e.target.value.replace(/\D/g, '')); setErrores({}) }} />
        ), 'Si no lo ves, revisa la carpeta de spam.')}
        {aviso && <p className="aviso aviso--info" role="status">{aviso}</p>}
        {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
        <button className="boton boton--principal" type="submit" disabled={ocupado}>
          {ocupado ? 'Creando tu negocio…' : 'Entrar a mi negocio'} <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
        </button>
        <div className="solicitud__enlaces">
          <button type="button" className="enlace-boton" onClick={pedirOtroCodigo}>Enviarme otro código</button>
          <button type="button" className="enlace-boton" onClick={() => { setPaso('datos'); setErrores({}) }}>Corregir mis datos</button>
        </div>
      </form>
    )
  }

  // Paso 1: los datos
  return (
    <form className="solicitud" onSubmit={enviarDatos} noValidate>
      <div className="solicitud__fila">
        {campo('nombre', 'Tu nombre', <input id="sol-nombre" autoComplete="name" value={datos.nombre} onChange={cambiar('nombre')} placeholder="Tu nombre y apellido" />)}
        {!completar && campo('correo', 'Correo', <input id="sol-correo" type="email" autoComplete="email" value={datos.correo} onChange={cambiar('correo')} placeholder="tu@correo.com" />)}
      </div>
      {!completar && <div className="solicitud__fila">
        {campo('clave', 'Contraseña', (
          <div className="campo-clave">
            <input id="sol-clave" type={verClave ? 'text' : 'password'} autoComplete="new-password" value={datos.clave} onChange={cambiar('clave')} />
            <button type="button" className="campo-clave__ojo" onClick={() => setVerClave(!verClave)} aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={verClave}>
              {verClave ? <IconEyeOff size={18} stroke={1.75} /> : <IconEye size={18} stroke={1.75} />}
            </button>
          </div>
        ), 'Mínimo 8, con mayúscula, minúscula, número y símbolo')}
        {campo('repetida', 'Repite la contraseña', <input id="sol-repetida" type={verClave ? 'text' : 'password'} autoComplete="new-password" value={datos.repetida} onChange={cambiar('repetida')} />)}
      </div>}
      <div className="solicitud__fila">
        {campo('negocio', 'Nombre del negocio', <input id="sol-negocio" value={datos.negocio} onChange={cambiar('negocio')} placeholder="Como lo conocen tus clientes" />)}
        {campo('tipo', 'Tipo de negocio', (
          <select id="sol-tipo" value={datos.tipo} onChange={cambiar('tipo')}>
            <option value="">Elige uno</option>
            <option value="tienda">Tienda de barrio</option>
            <option value="minimercado">Minimercado</option>
            <option value="cadena">Cadena con varias sedes</option>
            <option value="otro">Otro</option>
          </select>
        ))}
      </div>
      <div className="solicitud__fila">
        {campo('sedes', 'Sedes', <input id="sol-sedes" type="number" min="1" max="500" value={datos.sedes} onChange={cambiar('sedes')} />)}
        {campo('celular', 'Celular', <input id="sol-celular" type="tel" inputMode="numeric" autoComplete="tel-national" value={datos.celular} onChange={cambiar('celular')} placeholder="3001234567" />)}
      </div>
      <div className="solicitud__fila">
        {campo('ciudad', 'Ciudad o municipio', <><input id="sol-ciudad" list="sol-ciudades" autoComplete="address-level2" value={datos.ciudad} onChange={cambiar('ciudad')} placeholder="Ej: Medellín" /><datalist id="sol-ciudades">{CIUDADES.map((c) => <option key={c} value={c} />)}</datalist></>)}
        {campo('direccion', 'Dirección del negocio', <input id="sol-direccion" autoComplete="street-address" value={datos.direccion} onChange={cambiar('direccion')} placeholder="Calle 10 # 5-20, barrio Centro" />)}
      </div>
      {campo('mensaje', '¿Qué te gustaría mejorar? (opcional)', <textarea id="sol-mensaje" rows="2" value={datos.mensaje} onChange={cambiar('mensaje')} placeholder="Respondo tarde los WhatsApp y se me acaban productos" />)}

      <label className="casilla">
        <input type="checkbox" checked={datos.acepta_terminos} onChange={cambiar('acepta_terminos')} />
        <span>Acepto los <Link to="/terminos">términos de uso</Link> y la <Link to="/privacidad">política de tratamiento de datos</Link>.</span>
      </label>
      {errores.acepta_terminos && <span className="campo__error">{errores.acepta_terminos}</span>}

      {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
      <button className="boton boton--principal" type="submit" disabled={ocupado}>
        <IconSend size={18} stroke={1.75} aria-hidden="true" />
        {ocupado ? (completar ? 'Creando tu negocio…' : 'Creando tu cuenta…') : 'Crear mi negocio'}
      </button>
      <p className="campo__ayuda">Te enviamos un código al correo y entras de una vez. ¿Ya tienes cuenta? <Link to="/entrar">Entra aquí</Link>.</p>
    </form>
  )
}
