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

function conclusion({ id, detalle, grafica }) {
  const [primero, segundo, tercero] = grafica.valores

  if (id === 'h1' && Number.isFinite(primero) && Number.isFinite(tercero)) {
    return <><strong>{primero} %</strong> de los chats terminan en venta al responder en menos de 5 minutos, frente al <strong>{tercero} %</strong> después de 30 minutos.</>
  }

  if (id === 'h3' && Number.isFinite(primero) && Number.isFinite(segundo)) {
    return <>Cierran en venta el <strong>{primero} %</strong> de los chats con foto y el <strong>{segundo} %</strong> de los chats sin foto.</>
  }

  return detalle
}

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
        {datos && !datos.sin_datos && <>{datos.resumen} Basado en <strong>{datos.chats_analizados}</strong> chats de WhatsApp.</>}
        {datos?.sin_datos && 'Aquí verás qué hace que tus chats terminen en venta: qué tan rápido respondes, por qué se pierden ventas y si ayuda mandar foto.'}
        {!datos && 'Leyendo tus chats…'}
      </p>

      {/* Negocio sin chats: se dice con honestidad (nunca datos de otro negocio) */}
      {datos?.sin_datos && (
        <section className="tarjeta vacio" style={{ marginBottom: 24 }}>
          <IconMessageCircle size={36} stroke={1.5} aria-hidden="true" />
          <h2>Aún no hay chats de tu negocio</h2>
          <p>El ADN se calcula con los chats de WhatsApp que atiende el asistente cuando conectas tu número de WhatsApp Business.
            Mientras tanto, pega un chat abajo en "Analiza un chat" y la IA te dice qué mejorar.</p>
        </section>
      )}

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
                <h2>{hallazgo.titulo}</h2>
                <p className="hallazgo__conclusion">{conclusion(hallazgo)}</p>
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
