// =====================================================================
// Equipo.jsx · Quién tiene acceso al negocio y quién pidió VendeMás (solo administrador)
// 1. GET /equipo:      usuarios de los grupos de Cognito
// 2. GET /solicitudes: negocios que llenaron "Quiero VendeMás" en el inicio
// =====================================================================

import { useEffect, useState } from 'react'
import { IconInbox } from '@tabler/icons-react'
import { obtenerEquipo, obtenerSolicitudes } from '../api'

const NOMBRE_TIPO = { tienda: 'Tienda de barrio', minimercado: 'Minimercado', cadena: 'Cadena', otro: 'Otro' }

function Esqueleto() {
  return (
    <div className="tarjeta" style={{ display: 'grid', gap: 12 }}>
      {[1, 2].map((n) => <div key={n} className="esqueleto" style={{ height: 44 }} />)}
    </div>
  )
}

export default function Equipo() {
  const [personas, setPersonas] = useState(null)
  const [solicitudes, setSolicitudes] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    obtenerEquipo().then((datos) => setPersonas(datos.personas)).catch((e) => setError(e.message))
    obtenerSolicitudes().then((datos) => setSolicitudes(datos.solicitudes)).catch((e) => setError(e.message))
  }, [])

  const fila = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--borde)' }

  return (
    <>
      <h1 className="pagina__titulo">Equipo</h1>
      <p className="pagina__bajada">Las personas que pueden entrar a tu negocio y lo que puede hacer cada una.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* 1. Personas con acceso */}
      {!personas && !error && <Esqueleto />}
      {personas && (
        <ul className="tarjeta escalonado" style={{ listStyle: 'none', margin: 0, display: 'grid' }}>
          {personas.map((persona) => (
            <li key={persona.correo} style={fila}>
              <span>{persona.correo}</span>
              <span className={`etiqueta-rol${persona.rol === 'colaborador' ? ' etiqueta-rol--colaborador' : ''}`}>
                {persona.rol === 'administrador' ? 'Administrador' : 'Colaborador'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* 2. Solicitudes que llegaron desde el inicio público */}
      <h2 style={{ fontSize: 'var(--texto-lg)', margin: '32px 0 12px' }}>Solicitudes de nuevos negocios</h2>
      {!solicitudes && !error && <Esqueleto />}
      {solicitudes?.length === 0 && (
        <section className="tarjeta vacio">
          <IconInbox size={32} stroke={1.5} aria-hidden="true" />
          <h2>Aún no hay solicitudes</h2>
          <p>Cuando un negocio llene "Quiero VendeMás" en el inicio, aparecerá aquí.</p>
        </section>
      )}
      {solicitudes?.length > 0 && (
        <ul className="tarjeta escalonado" style={{ listStyle: 'none', margin: 0, display: 'grid' }}>
          {solicitudes.map((s) => (
            <li key={s.id} style={{ ...fila, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <span>
                <strong style={{ fontWeight: 500 }}>{s.negocio}</strong> · {s.nombre}
                <br /><span style={{ color: 'var(--tinta-suave)', fontSize: 'var(--texto-sm)' }}>{s.correo}{s.mensaje ? ` · "${s.mensaje}"` : ''}</span>
              </span>
              <span className="etiqueta-rol etiqueta-rol--colaborador">{NOMBRE_TIPO[s.tipo] ?? s.tipo} · {s.sedes} {s.sedes === 1 ? 'sede' : 'sedes'}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
