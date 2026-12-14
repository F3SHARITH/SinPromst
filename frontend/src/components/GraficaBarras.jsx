// =====================================================================
// GraficaBarras.jsx · Barras horizontales del ADN (de Kevin, ahora animadas)
// Las barras crecen desde 0 cuando la tarjeta aparece en pantalla.
// La barra más alta va en verde fuerte; las demás en un tono suave.
// =====================================================================

import { useAparecer } from '../hooks/animaciones'

export default function GraficaBarras({ grafica }) {
  const [ref, visible] = useAparecer()
  if (!grafica.etiquetas.length) return null

  const maximo = Math.max(...grafica.valores.filter(Number.isFinite))

  return (
    <figure className="grafica" ref={ref}>
      <figcaption>{grafica.titulo}</figcaption>
      <ul className="grafica__lista">
        {grafica.etiquetas.map((etiqueta, indice) => {
          const valor = grafica.valores[indice]
          const tieneDatos = Number.isFinite(valor)
          const ancho = Math.min(Math.max(valor, 0), 100)
          return (
            <li className="grafica__fila" key={etiqueta}>
              <div className="grafica__etiqueta">
                <span>{etiqueta}</span>
                <strong>{tieneDatos ? <>{valor}&nbsp;{grafica.unidad}</> : 'Sin datos'}</strong>
              </div>
              {tieneDatos && <div className="grafica__fondo" aria-hidden="true">
                <div
                  className={`grafica__barra${valor === maximo ? ' grafica__barra--mayor' : ''}`}
                  style={{ transform: `scaleX(${visible ? ancho / 100 : 0})`, transitionDelay: `${indice * 90}ms` }}
                />
              </div>}
            </li>
          )
        })}
      </ul>
      <div className="grafica__escala" aria-hidden="true">
        <span>0&nbsp;{grafica.unidad}</span>
        <span>50&nbsp;{grafica.unidad}</span>
        <span>100&nbsp;{grafica.unidad}</span>
      </div>
    </figure>
  )
}
