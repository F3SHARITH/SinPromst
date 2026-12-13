// =====================================================================
// Entrar.jsx · Login: formulario con correo y contraseña + botones de demo
// ---------------------------------------------------------------------
// 1. Si ya hay sesión, pasa directo a la app.
// 2. "Probar como…" abre una cuenta demo (sin contraseña en el navegador).
// 3. El formulario valida antes de enviar y muestra errores claros.
// 4. PRIMER INGRESO: si la persona entra con la clave temporal que le llegó
//    al correo, Cognito pide crear su propia contraseña (paso "Crea tu contraseña").
// =====================================================================

import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { IconArrowRight, IconBolt, IconCash, IconFileSpreadsheet, IconShieldCheck, IconUserCheck } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import './entrar.css'

// Las reglas de contraseña de Cognito, para avisar ANTES de enviar
function revisarClaveNueva(clave) {
  if (clave.length < 8) return 'Mínimo 8 caracteres.'
  if (!/[A-Z]/.test(clave) || !/[a-z]/.test(clave)) return 'Usa mayúsculas y minúsculas.'
  if (!/\d/.test(clave)) return 'Incluye al menos un número.'
  if (!/[^A-Za-z0-9]/.test(clave)) return 'Incluye al menos un símbolo (por ejemplo ! o #).'
  return ''
}

export default function Entrar() {
  const { usuario, entrar, entrarDemo, crearClave } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [reto, setReto] = useState(null) // { correo, session } en el primer ingreso
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [errores, setErrores] = useState({})
  const [ocupado, setOcupado] = useState('') // "formulario" | "administrador" | "colaborador" | "clave"

  // 1. Con sesión abierta no tiene sentido ver el login
  if (usuario) return <Navigate to={ubicacion.state?.desde ?? '/app'} replace />

  async function intentar(tipo, accion) {
    setOcupado(tipo)
    setErrores({})
    try {
      const resultado = await accion()
      if (resultado?.reto === 'NUEVA_CLAVE') return setReto(resultado) // 4. primer ingreso
      navegar(ubicacion.state?.desde ?? '/app', { replace: true, viewTransition: true })
    } catch (error) {
      setErrores({ general: error.message })
    } finally {
      setOcupado('')
    }
  }

  // 3. Validar el formulario antes de llamar a Cognito
  function enviar(evento) {
    evento.preventDefault()
    const nuevos = {}
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) nuevos.correo = 'Escribe un correo válido.'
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

  return (
    <div className="entrar">
      {/* Lado de marca: qué hace VendeMás (sin cifras inventadas) */}
      <section className="entrar__marca" aria-hidden="true">
        <Link className="entrar__logo" to="/">Vende<span>Más</span></Link>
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
        {reto ? (
          /* 4. Primer ingreso: crear la contraseña propia */
          <div className="entrar__caja entrada">
            <h1>Crea tu contraseña</h1>
            <p className="entrar__bajada">Es tu primer ingreso. La clave temporal del correo deja de servir cuando crees la tuya.</p>
            <form className="entrar__formulario" onSubmit={enviarClaveNueva} noValidate>
              <div className="campo">
                <label htmlFor="nueva">Contraseña nueva</label>
                <input id="nueva" type="password" autoComplete="new-password" value={nueva}
                  onChange={(e) => { setNueva(e.target.value); setErrores({}) }} aria-invalid={Boolean(errores.nueva)}
                  aria-describedby="reglas-clave" />
                <span id="reglas-clave" className="campo__ayuda">Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.</span>
                {errores.nueva && <span className="campo__error">{errores.nueva}</span>}
              </div>
              <div className="campo">
                <label htmlFor="repetida">Repite la contraseña</label>
                <input id="repetida" type="password" autoComplete="new-password" value={repetida}
                  onChange={(e) => { setRepetida(e.target.value); setErrores({}) }} aria-invalid={Boolean(errores.repetida)} />
                {errores.repetida && <span className="campo__error">{errores.repetida}</span>}
              </div>
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'clave' ? 'Guardando…' : 'Guardar y entrar'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        ) : (
          <div className="entrar__caja entrada">
            <h1>Entra a tu negocio</h1>
            <p className="entrar__bajada">¿Eres del jurado o quieres mirar? Prueba la demo con un clic.</p>
            {new URLSearchParams(ubicacion.search).get('sesion') === 'vencida' && (
              <p className="aviso aviso--info" role="status">Tu sesión venció por seguridad. Vuelve a entrar.</p>
            )}

            <div className="entrar__demo">
              <button className="boton boton--principal" type="button" disabled={Boolean(ocupado)}
                onClick={() => intentar('administrador', () => entrarDemo('administrador'))}>
                <IconShieldCheck size={18} stroke={1.75} aria-hidden="true" />
                {ocupado === 'administrador' ? 'Abriendo…' : 'Probar como administrador'}
              </button>
              <button className="boton" type="button" disabled={Boolean(ocupado)}
                onClick={() => intentar('colaborador', () => entrarDemo('colaborador'))}>
                <IconUserCheck size={18} stroke={1.75} aria-hidden="true" />
                {ocupado === 'colaborador' ? 'Abriendo…' : 'Probar como colaborador'}
              </button>
            </div>

            <p className="entrar__separador"><span>o entra con tu cuenta</span></p>

            <form className="entrar__formulario" onSubmit={enviar} noValidate>
              <div className="campo">
                <label htmlFor="correo">Correo</label>
                <input id="correo" type="email" autoComplete="email" placeholder="tu@correo.com"
                  value={correo} onChange={(e) => { setCorreo(e.target.value); setErrores({}) }}
                  aria-invalid={Boolean(errores.correo)} />
                {errores.correo && <span className="campo__error">{errores.correo}</span>}
              </div>
              <div className="campo">
                <label htmlFor="clave">Contraseña</label>
                <input id="clave" type="password" autoComplete="current-password"
                  value={clave} onChange={(e) => { setClave(e.target.value); setErrores({}) }}
                  aria-invalid={Boolean(errores.clave)} />
                {errores.clave && <span className="campo__error">{errores.clave}</span>}
              </div>
              {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
              <button className="boton boton--principal" type="submit" disabled={Boolean(ocupado)}>
                {ocupado === 'formulario' ? 'Entrando…' : 'Entrar'}
                <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
              </button>
            </form>

            <p className="entrar__nota">
              ¿Primera vez? Entra con la clave temporal que te llegó al correo. No hay registro público:
              pide acceso desde el <Link to="/#solicitar">inicio</Link>.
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
