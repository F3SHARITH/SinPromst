// =====================================================================
// Adn.jsx · "El ADN de tus ventas": lo que dicen los chats (lógica de Kevin)
// ---------------------------------------------------------------------
// 1. Carga los hallazgos de GET /adn
// 2. Muestra cada hallazgo con su ícono y una gráfica que se anima al aparecer
// 3. Debajo, la herramienta "Analiza un chat" (componente AnalizarChat)
// =====================================================================

import { useEffect, useState } from 'react'
import { IconBolt, IconCamera, IconMessageCircle, IconTruckDelivery } from '@tabler/icons-react'
import { obtenerAdn } from '../api'
import GraficaBarras from '../components/GraficaBarras'
import AnalizarChat from './AnalizarChat'
import './adn.css'

// Ícono para cada hallazgo (el JSON trae emojis; en la interfaz usamos íconos)
const ICONO_HALLAZGO = { h1: IconBolt, h2: IconTruckDelivery, h3: IconCamera }

export default function Adn() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    obtenerAdn()
      .then((respuesta) => activo && setDatos(respuesta))
      .catch((e) => activo && setError(e.message))
    return () => { activo = false }
  }, [])

  return (
    <>
      <h1 className="pagina__titulo">El ADN de tus ventas</h1>
      <p className="pagina__bajada">
        {datos ? <>{datos.resumen} Basado en <strong>{datos.chats_analizados}</strong> chats de WhatsApp.</> : 'Leyendo tus chats…'}
      </p>

      {datos?.calculado_en_vivo && <p className="etiqueta-vivo">Calculado en vivo con Amazon Athena sobre tus chats</p>}
      {datos?.desde_respaldo && <p className="aviso aviso--info">Mostramos el último análisis guardado: Athena no respondió a tiempo.</p>}
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {!datos && !error && (
        <div className="hallazgos">
          {[1, 2, 3].map((n) => <div key={n} className="esqueleto" style={{ height: 260, borderRadius: 16 }} />)}
        </div>
      )}

      {datos && (
        <div className="hallazgos escalonado">
          {datos.hallazgos.map((hallazgo) => {
            const Icono = ICONO_HALLAZGO[hallazgo.id] ?? IconMessageCircle
            return (
              <article className="hallazgo" key={hallazgo.id}>
                <span className="hallazgo__icono"><Icono size={22} stroke={1.75} aria-hidden="true" /></span>
                <h3>{hallazgo.titulo}</h3>
                <p>{hallazgo.detalle}</p>
                <GraficaBarras grafica={hallazgo.grafica} />
              </article>
            )
          })}
        </div>
      )}

      <AnalizarChat />
    </>
  )
}
