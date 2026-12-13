// =====================================================================
// Equipo.jsx · Quién tiene acceso al negocio (solo administrador)
// Lee GET /equipo, que trae los usuarios de los grupos de Cognito.
// =====================================================================

import { useEffect, useState } from 'react'
import { obtenerEquipo } from '../api'

export default function Equipo() {
  const [personas, setPersonas] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    obtenerEquipo()
      .then((datos) => setPersonas(datos.personas))
      .catch((e) => setError(e.message))
  }, [])

  return (
    <>
      <h1 className="pagina__titulo">Equipo</h1>
      <p className="pagina__bajada">Las personas que pueden entrar a tu negocio y lo que puede hacer cada una.</p>

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {!personas && !error && (
        <div className="tarjeta" style={{ display: 'grid', gap: 12 }}>
          {[1, 2].map((n) => <div key={n} className="esqueleto" style={{ height: 44 }} />)}
        </div>
      )}

      {personas && (
        <ul className="tarjeta escalonado" style={{ listStyle: 'none', margin: 0, display: 'grid', gap: 4 }}>
          {personas.map((persona) => (
            <li key={persona.correo} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--borde)' }}>
              <span>{persona.correo}</span>
              <span className={`etiqueta-rol${persona.rol === 'colaborador' ? ' etiqueta-rol--colaborador' : ''}`}>
                {persona.rol === 'administrador' ? 'Administrador' : 'Colaborador'}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="aviso aviso--info" style={{ marginTop: 16 }}>
        Invitar personas desde aquí llega pronto. Por ahora las crea el administrador en Cognito.
      </p>
    </>
  )
}
