// =====================================================================
// Entrar.jsx · Login: formulario con correo y contraseña + botones de demo
// ---------------------------------------------------------------------
// 1. Si ya hay sesión, pasa directo a la app.
// 2. "Probar como…" abre una cuenta demo (sin contraseña en el navegador).
// 3. El formulario valida antes de enviar y muestra errores claros.
// =====================================================================

import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { IconArrowRight, IconBolt, IconPackage, IconRefresh, IconShieldCheck, IconUserCheck } from '@tabler/icons-react'
import { useSesion } from '../sesion/SesionContexto'
import './entrar.css'

export default function Entrar() {
  const { usuario, entrar, entrarDemo } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [errores, setErrores] = useState({})
  const [ocupado, setOcupado] = useState('') // "formulario" | "administrador" | "colaborador"

  // 1. Con sesión abierta no tiene sentido ver el login
  if (usuario) return <Navigate to={ubicacion.state?.desde ?? '/app'} replace />

  async function intentar(tipo, accion) {
    setOcupado(tipo)
    setErrores({})
    try {
      await accion()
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
    if (clave.length < 8) nuevos.clave = 'La contraseña tiene al menos 8 caracteres.'
    if (Object.keys(nuevos).length) return setErrores(nuevos)
    intentar('formulario', () => entrar(correo, clave))
  }

  return (
    <div className="entrar">
      {/* Lado de marca */}
      <section className="entrar__marca" aria-hidden="true">
        <Link className="entrar__logo" to="/">Vende<span>Más</span></Link>
        <div className="entrar__mensaje">
          <p className="entrar__cifra">$476.701</p>
          <p>en juego hoy en la tienda de demo, repartidos en 5 acciones.</p>
        </div>
        <ul className="entrar__lista escalonado">
          <li><IconPackage size={18} stroke={1.75} /> La gaseosa se agota el sábado</li>
          <li><IconRefresh size={18} stroke={1.75} /> 10 clientes frecuentes dejaron de venir</li>
          <li><IconBolt size={18} stroke={1.75} /> El asistente responde lo básico en segundos</li>
        </ul>
      </section>

      {/* Lado del formulario */}
      <main className="entrar__panel">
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
              <input id="correo" type="email" autoComplete="email" placeholder="carmen@minegocio.co"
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
            Las cuentas las crea el administrador de cada negocio. No hay registro público.
          </p>
        </div>
      </main>
    </div>
  )
}
