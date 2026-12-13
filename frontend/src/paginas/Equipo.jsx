// =====================================================================
// Equipo.jsx · Las personas de MI negocio (solo administrador)
// ---------------------------------------------------------------------
// 1. GET /equipo: quién puede entrar a mi negocio y con qué rol
// 2. Invitar a un colaborador: le llega un correo con su clave temporal
// 3. Retirar a un colaborador: ya no puede entrar (no se borra su historial)
// Las solicitudes de negocios nuevos YA NO están aquí: las ve solo el equipo
// VendeMás (pantalla Negocios), porque son datos de otros negocios.
// =====================================================================

import { useEffect, useState } from 'react'
import { IconUserMinus, IconUserPlus } from '@tabler/icons-react'
import { invitarColaborador, obtenerEquipo, retirarColaborador } from '../api'
import { useAviso } from '../diseno/Avisos'

const QUE_HACE = {
  administrador: 'Ve todo el negocio, carga datos, cambia productos y maneja el equipo.',
  colaborador: 'Vende en la Caja, ve y marca las acciones, usa el asistente y ve los clientes. No ve cifras de plata ni cambia el negocio.',
}

export default function Equipo() {
  const avisar = useAviso()
  const [personas, setPersonas] = useState(null)
  const [yo, setYo] = useState('')
  const [formulario, setFormulario] = useState({ nombre: '', correo: '' })
  const [errores, setErrores] = useState({})
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState('')

  function cargar() {
    obtenerEquipo().then((d) => { setPersonas(d.personas); setYo(d.yo) }).catch((e) => setError(e.message))
  }
  useEffect(cargar, [])

  async function invitar(evento) {
    evento.preventDefault()
    setErrores({})
    setOcupado('invitar')
    try {
      const respuesta = await invitarColaborador(formulario)
      avisar(respuesta.aviso ?? 'Invitación enviada')
      if (!respuesta.modo_demo) {
        setFormulario({ nombre: '', correo: '' })
        cargar()
      }
    } catch (e) {
      setErrores({ ...e.errores, general: Object.keys(e.errores ?? {}).length ? '' : e.message })
    } finally {
      setOcupado('')
    }
  }

  async function retirar(persona) {
    if (!window.confirm(`¿Retirar a ${persona.nombre || persona.correo}? Ya no podrá entrar al negocio.`)) return
    setOcupado(persona.sub)
    try {
      const respuesta = await retirarColaborador(persona.sub)
      avisar(respuesta.aviso ?? `${persona.nombre || persona.correo} fue retirado`)
      if (!respuesta.modo_demo) cargar()
    } catch (e) {
      avisar(e.message)
    } finally {
      setOcupado('')
    }
  }

  const fila = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--borde)', flexWrap: 'wrap' }

  return (
    <>
      <h1 className="pagina__titulo">Equipo</h1>
      <p className="pagina__bajada">Las personas que pueden entrar a tu negocio y lo que puede hacer cada una.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 1. Personas con acceso */}
      {!personas && !error && <div className="esqueleto" style={{ height: 120, borderRadius: 12 }} />}
      {personas && (
        <ul className="tarjeta escalonado" style={{ listStyle: 'none', margin: 0, display: 'grid' }}>
          {personas.map((persona) => (
            <li key={persona.sub} style={{ ...fila, opacity: persona.estado === 'retirado' ? 0.55 : 1 }}>
              <span>
                <strong style={{ fontWeight: 500 }}>{persona.nombre || persona.correo}</strong>
                <br /><span style={{ color: 'var(--tinta-suave)', fontSize: 'var(--texto-sm)' }}>{persona.correo}{persona.estado === 'retirado' ? ' · retirado' : ''}</span>
              </span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className={`etiqueta-rol${persona.rol === 'colaborador' ? ' etiqueta-rol--colaborador' : ''}`} title={QUE_HACE[persona.rol]}>
                  {persona.rol === 'administrador' ? 'Administrador' : 'Colaborador'}
                </span>
                {persona.rol === 'colaborador' && persona.estado !== 'retirado' && persona.sub !== yo && (
                  <button className="boton boton--fantasma" type="button" disabled={ocupado === persona.sub} onClick={() => retirar(persona)}>
                    <IconUserMinus size={16} stroke={1.75} aria-hidden="true" /> Retirar
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* 2. Invitar */}
      <h2 style={{ fontSize: 'var(--texto-lg)', margin: '32px 0 8px' }}>Invitar a un colaborador</h2>
      <p className="campo__ayuda" style={{ margin: '0 0 12px' }}>{QUE_HACE.colaborador}</p>
      <form className="tarjeta negocio-formulario" onSubmit={invitar} noValidate>
        <div className="negocio-fila">
          <div className="campo">
            <label htmlFor="inv-nombre">Nombre</label>
            <input id="inv-nombre" value={formulario.nombre} onChange={(e) => setFormulario({ ...formulario, nombre: e.target.value })}
              aria-invalid={Boolean(errores.nombre)} />
            {errores.nombre && <span className="campo__error">{errores.nombre}</span>}
          </div>
          <div className="campo">
            <label htmlFor="inv-correo">Correo</label>
            <input id="inv-correo" type="email" value={formulario.correo} onChange={(e) => setFormulario({ ...formulario, correo: e.target.value })}
              aria-invalid={Boolean(errores.correo)} />
            {errores.correo && <span className="campo__error">{errores.correo}</span>}
          </div>
        </div>
        <p className="campo__ayuda">Le llegará un correo de AWS con una clave temporal. Al entrar por primera vez, crea su propia contraseña.</p>
        {errores.general && <p className="aviso aviso--error" role="alert">{errores.general}</p>}
        <button className="boton boton--principal" type="submit" disabled={ocupado === 'invitar'}>
          <IconUserPlus size={18} stroke={1.75} aria-hidden="true" /> {ocupado === 'invitar' ? 'Invitando…' : 'Invitar'}
        </button>
      </form>
    </>
  )
}
