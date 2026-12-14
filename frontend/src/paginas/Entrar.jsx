// =====================================================================
// Entrar.jsx · Login: formulario con correo y contraseña + botones de demo
// ---------------------------------------------------------------------
// 1. Si ya hay sesión, pasa directo a la app.
// 2. "Ver demo (jurado)" despliega los dos accesos de prueba.
// 3. El formulario valida antes de enviar y muestra errores claros.
// 4. PRIMER INGRESO: si la persona entra con la clave temporal que le llegó
//    al correo, Cognito pide crear su propia contraseña (paso "Crea tu contraseña").
// 5. ¿OLVIDASTE TU CONTRASEÑA?: Cognito manda un código al correo y con él
//    la persona crea una clave nueva (pasos "correo" y "código").
// Siempre hay un botón visible para volver al inicio público.
// =====================================================================

import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import {
  IconArrowLeft, IconArrowRight, IconBolt, IconCash, IconEye, IconEyeOff,
  IconFileSpreadsheet, IconShieldCheck, IconUserCheck, IconLayoutDashboard,
} from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import { puedeVer } from '../diseno/menu'
import { cambiarClaveConCodigo, pedirCodigoClave } from '../sesion/cognito'
import './entrar.css'

// Las reglas de contraseña de Cognito, para avisar ANTES de enviar
function revisarClaveNueva(clave) {
  if (clave.length < 8) return 'Mínimo 8 caracteres.'
  if (!/[A-Z]/.test(clave) || !/[a-z]/.test(clave)) return 'Usa mayúsculas y minúsculas.'
  if (!/\d/.test(clave)) return 'Incluye al menos un número.'
  if (!/[^A-Za-z0-9]/.test(clave)) return 'Incluye al menos un símbolo (por ejemplo ! o #).'
  return ''
}

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
// Las 3 cuentas de demostración, una por rol (cada una con su correo y su contraseña)
const CUENTAS_DEMO = [
  { rol: 'administrador', texto: 'Dueño del negocio', correo: 'demo-admin@vendemas.example', Icono: IconShieldCheck },
  { rol: 'colaborador', texto: 'Empleado', correo: 'demo-colaborador@vendemas.example', Icono: IconUserCheck },
  { rol: 'plataforma', texto: 'Admin VendeMás', correo: 'demo-vendemas@vendemas.example', Icono: IconLayoutDashboard },
]
const DOMINIO_DEMO = '@vendemas.example' // las cuentas demo no tienen correo real

// Campo de contraseña con botón de ojo para mostrar u ocultar lo que se escribe
function CampoClave({ id, etiqueta, valor, alCambiar, error, autoComplete, ayuda }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="campo-clave">
        <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete}
          value={valor} onChange={(e) => alCambiar(e.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={ayuda ? `${id}-ayuda` : undefined} />
        <button type="button" className="campo-clave__ojo" onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={visible}>
          {visible ? <IconEyeOff size={18} stroke={1.75} /> : <IconEye size={18} stroke={1.75} />}
        </button>
      </div>
      {ayuda && <span id={`${id}-ayuda`} className="campo__ayuda">{ayuda}</span>}
      {error && <span className="campo__error">{error}</span>}
    </div>
  )
}

export default function Entrar() {
  const { usuario, entrar, entrarDemo, crearClave } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [tipoCuenta, setTipoCuenta] = useState('dueno')
  const [reto, setReto] = useState(null) // { correo, session } en el primer ingreso
  const [recuperar, setRecuperar] = useState('') // "" | "correo" | "codigo"  (¿olvidaste tu contraseña?)
  const [codigo, setCodigo] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [errores, setErrores] = useState({})
  const [errorDemo, setErrorDemo] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState('') // "formulario" | "administrador" | "colaborador" | "clave" | "recuperar"

  // 1. Con sesión abierta no tiene sentido ver el login
  if (usuario) return <Navigate to={destinoPara(usuario.rol)} replace />

  // A dónde ir al entrar: la pantalla donde estaba la sesión anterior SOLO si este rol puede verla.
  // (Si antes salió el Admin desde "Uso de la plataforma", el Empleado no debe caer ahí.)
  function destinoPara(rol) {
    const desde = ubicacion.state?.desde
    return desde && rol && puedeVer(rol, desde) ? desde : '/app'
  }

  async function intentar(tipo, accion) {
    setOcupado(tipo)
    setErrores({})
    setErrorDemo('')
    try {
      const resultado = await accion()
      if (resultado?.reto === 'NUEVA_CLAVE') return setReto(resultado) // 4. primer ingreso
      navegar(destinoPara(resultado?.rol), { replace: true, viewTransition: true })
    } catch (error) {
      if (CUENTAS_DEMO.some((c) => c.rol === tipo)) setErrorDemo(error.message)
      else setErrores({ general: error.message })
    } finally {
      setOcupado('')
    }
  }

  // 3. Validar el formulario antes de llamar a Cognito
  function enviar(evento) {
    evento.preventDefault()
    const nuevos = {}
    if (!CORREO_VALIDO.test(correo.trim())) nuevos.correo = 'Escribe un correo válido.'
    if (clave.length < 6) nuevos.clave = 'Escribe tu contraseña (o la clave temporal que te llegó al correo).'
    if (Object.keys(nuevos).length) return setErrores(nuevos)
    intentar('formulario', () => entrar(correo, clave))
  }

  function enviarClaveNueva(evento) {
    evento.preventDefault()
    const problema = revisarClaveNueva(nueva)
    if (problema) return setErrores({ nueva: problema })
    if (nueva !== repetida) return setErrores({ repetida: 'Las dos contraseñas no coinciden.' })
    intentar('clave', () => crearClave(reto.correo, reto.session, nueva))
  }

  // 5a. ¿Olvidaste tu contraseña? Pedir el código al correo
  async function enviarCorreoRecuperar(evento) {
    evento.preventDefault()
    const limpio = correo.trim().toLowerCase()
    if (!CORREO_VALIDO.test(limpio)) return setErrores({ correo: 'Escribe un correo válido.' })
    if (limpio.endsWith(DOMINIO_DEMO)) {
      return setErrores({ correo: 'Para acceder con una cuenta demo, vuelve a la pantalla de ingreso y abre «Ver demo (jurado)».' })
    }
    setOcupado('recuperar')
    setErrores({})
    try {
      await pedirCodigoClave(limpio)
      setCodigo('')
      setNueva('')
      setRepetida('')
      setAviso(`Si ${limpio} tiene una cuenta, te llegó un código de 6 dígitos. Revisa también la carpeta de spam.`)
      setRecuperar('codigo')
    } catch (error) {
      setErrores({ general: error.message })
    } finally {
      setOcupado('')
    }
  }

  // 5b. Con el código, guardar la clave nueva y entrar de una vez
  async function enviarCodigo(evento) {
    evento.preventDefault()
    const nuevos = {}
    if (!/^\d{6}$/.test(codigo.trim())) nuevos.codigo = 'El código tiene 6 números.'
    const problema = revisarClaveNueva(nueva)
    if (problema) nuevos.nueva = problema
    else if (nueva !== repetida) nuevos.repetida = 'Las dos contraseñas no coinciden.'
    if (Object.keys(nuevos).length) return setErrores(nuevos)
    intentar('recuperar', async () => {
      await cambiarClaveConCodigo(correo, codigo, nueva)
      return entrar(correo, nueva)
    })
  }

  function volverAlLogin() {
    setRecuperar('')
    setErrores({})
    setAviso('')
  }

  // Cambiar un campo borra los errores viejos
  const alCambiar = (fijar) => (valor) => { fijar(valor); setErrores({}) }

  return (
    <div className="entrar">
      {/* Lado de marca: qué hace VendeMás (sin cifras inventadas) */}
      <section className="entrar__marca" aria-hidden="true">
        <Link className="entrar__logo" to="/" tabIndex={-1}>Vende<span>Más</span></Link>
        <div className="entrar__mensaje">
          <p className="entrar__cifra">5 acciones</p>
          <p>para vender más hoy, calculadas con las ventas de tu propio negocio.</p>
        </div>
        <ul className="entrar__lista escalonado">
          <li><IconCash size={18} stroke={1.75} /> Registra cada venta en la Caja</li>
          <li><IconFileSpreadsheet size={18} stroke={1.75} /> O carga el Excel de tu caja</li>
          <li><IconBolt size={18} stroke={1.75} /> Y mira qué hacer hoy, con la plata en juego</li>
        </ul>
      </section>

      {/* Lado del formulario */}
      <main className="entrar__panel">
        {/* Botón visible para regresar a la página pública (antes solo estaba el logo) */}
        <Link className="boton entrar__volver" to="/">
          <IconArrowLeft size={18} stroke={1.75} aria-hidden="true" /> Volver al inicio
        </Link>

        {reto ? (
          /* 4. Primer ingreso: crear la contraseña propia */
          <div className="entrar__caja entrada">
            <h1>Crea tu contraseña</h1>
            <p className="entrar__bajada">Es tu primer ingreso. La clave temporal del correo deja de servir cuando crees la tuya.</p>
            <form className="entrar__formulario" onSubmit={enviarClaveNueva} noValidate>
              <CampoClave id="nueva" etiqueta="Contraseña nueva" valor={nueva} alCambiar={alCambiar(setNueva)}
                error={errores.nueva} autoComplete="new-password"
                ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." />
              <CampoClave id="repetida" etiqueta="Repite la contraseña" valor={repetida} alCambiar={alCambiar(setRepetida)}
                error={errores.repetida} autoComplete="new-password" />
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'clave' ? 'Guardando…' : 'Guardar y entrar'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        ) : recuperar === 'correo' ? (
          /* 5a. ¿Olvidaste tu contraseña? Paso 1: el correo */
          <div className="entrar__caja entrada">
            <h1>Recupera tu contraseña</h1>
            <p className="entrar__bajada">Escribe el correo con el que entras. Te mandaremos un código para crear una contraseña nueva.</p>
            <form className="entrar__formulario" onSubmit={enviarCorreoRecuperar} noValidate>
              <div className="campo">
                <label htmlFor="correo-recuperar">Correo</label>
                <input id="correo-recuperar" type="email" autoComplete="email" placeholder="tu@correo.com"
                  value={correo} onChange={(e) => alCambiar(setCorreo)(e.target.value)}
                  aria-invalid={Boolean(errores.correo)} />
                {errores.correo && <span className="campo__error">{errores.correo}</span>}
              </div>
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'recuperar' ? 'Enviando…' : 'Enviar código'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
              <button className="entrar__olvido" type="button" onClick={volverAlLogin}>Ya la recordé, volver a entrar</button>
            </form>
          </div>
        ) : recuperar === 'codigo' ? (
          /* 5b. ¿Olvidaste tu contraseña? Paso 2: código + clave nueva */
          <div className="entrar__caja entrada">
            <h1>Crea una contraseña nueva</h1>
            {aviso && <p className="aviso aviso--info" role="status">{aviso}</p>}
            <form className="entrar__formulario" onSubmit={enviarCodigo} noValidate>
              <div className="campo">
                <label htmlFor="codigo">Código del correo</label>
                <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456"
                  value={codigo} onChange={(e) => alCambiar(setCodigo)(e.target.value.replace(/\D/g, ''))}
                  aria-invalid={Boolean(errores.codigo)} />
                {errores.codigo && <span className="campo__error">{errores.codigo}</span>}
              </div>
              <CampoClave id="nueva-recuperar" etiqueta="Contraseña nueva" valor={nueva} alCambiar={alCambiar(setNueva)}
                error={errores.nueva} autoComplete="new-password"
                ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." />
              <CampoClave id="repetida-recuperar" etiqueta="Repite la contraseña" valor={repetida} alCambiar={alCambiar(setRepetida)}
                error={errores.repetida} autoComplete="new-password" />
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'recuperar' ? 'Guardando…' : 'Guardar y entrar'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
              <button className="entrar__olvido" type="button" onClick={() => { setRecuperar('correo'); setErrores({}) }}>
                No me llegó: pedir otro código
              </button>
            </form>
          </div>
        ) : (
          <div className="entrar__caja entrada">
            <h1>Entra a tu negocio</h1>
            <details className="entrar__jurado">
              <summary>Ver demo (jurado)</summary>
              <div className="entrar__demo">
                {/* Un botón por rol, con su correo. La contraseña está cifrada en AWS (SSM): no llega aquí */}
                {CUENTAS_DEMO.map(({ rol, texto, correo, Icono }) => (
                  <button key={rol} className="boton entrar__demo-boton" type="button" disabled={Boolean(ocupado)}
                    onClick={() => intentar(rol, () => entrarDemo(rol))}>
                    <span className="entrar__demo-rol">
                      <Icono size={18} stroke={1.75} aria-hidden="true" />
                      {ocupado === rol ? 'Abriendo…' : texto}
                    </span>
                    <span className="entrar__demo-correo">{correo}</span>
                  </button>
                ))}
                {errorDemo && <p className="aviso aviso--error" role="alert">{errorDemo}</p>}
              </div>
            </details>
            {new URLSearchParams(ubicacion.search).get('sesion') === 'vencida' && (
              <p className="aviso aviso--info" role="status">Tu sesión venció por seguridad. Vuelve a entrar.</p>
            )}

            <div className="pestanas entrar__roles" role="group" aria-label="Tipo de cuenta">
              <button type="button" aria-pressed={tipoCuenta === 'dueno'} onClick={() => setTipoCuenta('dueno')}>
                Dueño del negocio
              </button>
              <button type="button" aria-pressed={tipoCuenta === 'empleado'} onClick={() => setTipoCuenta('empleado')}>
                Empleado
              </button>
            </div>
            <p id="entrar-ayuda-rol" className="entrar__ayuda-rol" aria-live="polite">
              {tipoCuenta === 'dueno'
                ? 'Usa el correo y la contraseña de tu cuenta de dueño.'
                : 'Usa el correo y la contraseña de la cuenta que te dio el dueño.'}
            </p>

            <form className="entrar__formulario" onSubmit={enviar} aria-describedby="entrar-ayuda-rol" noValidate>
              <div className="campo">
                <label htmlFor="correo">Correo</label>
                <input id="correo" type="email" autoComplete="email" placeholder="tu@correo.com"
                  value={correo} onChange={(e) => alCambiar(setCorreo)(e.target.value)}
                  aria-invalid={Boolean(errores.correo)} />
                {errores.correo && <span className="campo__error">{errores.correo}</span>}
              </div>
              <CampoClave id="clave" etiqueta="Contraseña" valor={clave} alCambiar={alCambiar(setClave)}
                error={errores.clave} autoComplete="current-password" />
              <button className="entrar__olvido" type="button" onClick={() => { setRecuperar('correo'); setErrores({}) }}>
                ¿Olvidaste tu contraseña?
              </button>
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'formulario' ? 'Entrando…' : 'Entrar'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
            </form>

            <p className="entrar__nota">
              ¿Aún no tienes cuenta? <Link to="/#solicitar">Crea tu negocio</Link> en un minuto: te enviamos un código al correo y entras de una vez.
              Si te invitaron como empleado, entra con la clave temporal que te llegó al correo.
            </p>
            <p className="entrar__nota">
              <Link to="/terminos">Términos de uso</Link> · <Link to="/privacidad">Política de datos</Link>
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
