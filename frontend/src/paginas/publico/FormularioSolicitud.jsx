// =====================================================================
// FormularioSolicitud.jsx · "Quiero VendeMás para mi negocio"
// ---------------------------------------------------------------------
// No es un registro: guarda la solicitud y el equipo crea la cuenta.
// 1. valida en el navegador (errores al lado de cada campo) y exige aceptar
//    los términos y la política de datos (Ley 1581 de 2012).
//    El correo se revisa con cuidado: formato, y errores de escritura comunes
//    ("gmial.com" → "¿Quisiste decir gmail.com?").
// 2. envía a POST /solicitudes (el servidor además revisa que el dominio reciba correos)
// 3. muestra un mensaje de confirmación animado
// =====================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { IconCircleCheck, IconSend } from '@tabler/icons-react'
import { enviarSolicitud } from '../../api'

const VACIO = { nombre: '', negocio: '', tipo: '', correo: '', celular: '', ciudad: '', direccion: '', sedes: '1', mensaje: '', sitio_web: '', acepta_terminos: false }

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

function validar(datos) {
  const errores = {}
  if (datos.nombre.trim().length < 2) errores.nombre = 'Escribe tu nombre'
  if (datos.negocio.trim().length < 2) errores.negocio = 'Escribe el nombre de tu negocio'
  if (!datos.tipo) errores.tipo = 'Elige el tipo de negocio'
  const problemaCorreo = revisarCorreo(datos.correo)
  if (problemaCorreo) errores.correo = problemaCorreo
  const celular = datos.celular.replace(/[\s()-]/g, '').replace(/^\+?57/, '')
  if (!/^3\d{9}$/.test(celular)) errores.celular = 'Celular de 10 dígitos que empiece por 3'
  if (datos.ciudad.trim().length < 3) errores.ciudad = 'Escribe la ciudad o municipio'
  if (datos.direccion.trim().length < 5) errores.direccion = 'Escribe la dirección del negocio'
  const sedes = Number(datos.sedes)
  if (!Number.isInteger(sedes) || sedes < 1 || sedes > 500) errores.sedes = 'Las sedes van de 1 a 500'
  if (!datos.acepta_terminos) errores.acepta_terminos = 'Debes aceptar los términos y la política de datos'
  return errores
}

export default function FormularioSolicitud() {
  const [datos, setDatos] = useState(VACIO)
  const [errores, setErrores] = useState({})
  const [estado, setEstado] = useState('') // "" | "enviando" | "enviada"
  const [errorGeneral, setErrorGeneral] = useState('')
  const [respuesta, setRespuesta] = useState(null) // { aprobada_automaticamente, mensaje }

  const cambiar = (campo) => (evento) => {
    setDatos({ ...datos, [campo]: evento.target.value })
    setErrores({ ...errores, [campo]: undefined }) // el error se borra al corregir
  }

  async function enviar(evento) {
    evento.preventDefault()
    const encontrados = validar(datos)
    if (Object.keys(encontrados).length) return setErrores(encontrados)

    setEstado('enviando')
    setErrorGeneral('')
    try {
      setRespuesta(await enviarSolicitud({ ...datos, sedes: Number(datos.sedes) }))
      setEstado('enviada')
    } catch (error) {
      setErrores(error.errores ?? {})
      setErrorGeneral(error.message)
      setEstado('')
    }
  }

  if (estado === 'enviada') {
    return (
      <div className="solicitud solicitud--lista entrada" role="status">
        <IconCircleCheck size={40} stroke={1.5} aria-hidden="true" />
        {/* Si cumplió los requisitos, el negocio ya está creado; si no, queda en revisión */}
        <h3>{respuesta?.aprobada_automaticamente ? 'Tu negocio ya está creado' : 'Recibimos tu solicitud'}</h3>
        <p>{respuesta?.mensaje ?? `Cuando el equipo VendeMás apruebe ${datos.negocio}, te llegará a ${datos.correo} un correo con tu clave temporal para entrar.`}</p>
        {respuesta?.aprobada_automaticamente && <Link className="boton boton--principal" to="/entrar">Ir a entrar</Link>}
      </div>
    )
  }

  const campo = (nombre, etiqueta, entrada) => (
    <div className="campo">
      <label htmlFor={`sol-${nombre}`}>{etiqueta}</label>
      {entrada}
      {errores[nombre] && <span className="campo__error">{errores[nombre]}</span>}
    </div>
  )

  return (
    <form className="solicitud" onSubmit={enviar} noValidate>
      <div className="solicitud__fila">
        {campo('nombre', 'Tu nombre', <input id="sol-nombre" autoComplete="name" value={datos.nombre} onChange={cambiar('nombre')} placeholder="Tu nombre y apellido" />)}
        {campo('correo', 'Correo', <input id="sol-correo" type="email" autoComplete="email" value={datos.correo} onChange={cambiar('correo')} placeholder="tu@correo.com" />)}
      </div>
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
        {campo('sedes', 'Sedes', <input id="sol-sedes" type="number" min="1" max="500" value={datos.sedes} onChange={cambiar('sedes')} />)}
      </div>
      {/* Requisitos para entrar de una vez: celular, ciudad y dirección (además de un correo real) */}
      <div className="solicitud__fila">
        {campo('celular', 'Celular', <input id="sol-celular" type="tel" inputMode="numeric" autoComplete="tel-national" value={datos.celular} onChange={cambiar('celular')} placeholder="3001234567" />)}
        {campo('ciudad', 'Ciudad o municipio', <><input id="sol-ciudad" list="sol-ciudades" autoComplete="address-level2" value={datos.ciudad} onChange={cambiar('ciudad')} placeholder="Ej: Medellín" /><datalist id="sol-ciudades">{CIUDADES.map((c) => <option key={c} value={c} />)}</datalist></>)}
        {campo('direccion', 'Dirección del negocio', <input id="sol-direccion" autoComplete="street-address" value={datos.direccion} onChange={cambiar('direccion')} placeholder="Calle 10 # 5-20, barrio Centro" />)}
      </div>
      <p className="campo__ayuda">Si tu correo es real y llenas todo, tu negocio se crea al instante y te llega la clave al correo.</p>
      {campo('mensaje', '¿Qué te gustaría mejorar? (opcional)', <textarea id="sol-mensaje" rows="3" value={datos.mensaje} onChange={cambiar('mensaje')} placeholder="Respondo tarde los WhatsApp y se me acaban productos" />)}

      <label className="casilla">
        <input type="checkbox" checked={datos.acepta_terminos}
          onChange={(e) => { setDatos({ ...datos, acepta_terminos: e.target.checked }); setErrores({ ...errores, acepta_terminos: undefined }) }} />
        <span>Acepto los <Link to="/terminos">términos de uso</Link> y la <Link to="/privacidad">política de tratamiento de datos</Link>.</span>
      </label>
      {errores.acepta_terminos && <span className="campo__error">{errores.acepta_terminos}</span>}

      {/* Campo trampa para robots: una persona no lo ve */}
      <input className="trampa" tabIndex={-1} autoComplete="off" aria-hidden="true" value={datos.sitio_web} onChange={cambiar('sitio_web')} />

      {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}
      <button className="boton boton--principal" type="submit" disabled={estado === 'enviando'}>
        <IconSend size={18} stroke={1.75} aria-hidden="true" />
        {estado === 'enviando' ? 'Enviando…' : 'Enviar solicitud'}
      </button>
    </form>
  )
}
