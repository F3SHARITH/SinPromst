export default function GraficaBarras({ grafica }) {
  return (
    <figure className="grafica">
      <figcaption>{grafica.titulo}</figcaption>
      <ul className="grafica__lista">
        {grafica.etiquetas.map((etiqueta, indice) => {
          const valor = grafica.valores[indice]
          const ancho = Math.min(Math.max(valor, 0), 100)

          return (
            <li className="grafica__fila" key={etiqueta}>
              <div className="grafica__etiqueta">
                <span>{etiqueta}</span>
                <strong>{valor}{grafica.unidad}</strong>
              </div>
              <div
                className="grafica__fondo"
                role="img"
                aria-label={`${etiqueta}: ${valor}${grafica.unidad}`}
              >
                <div className="grafica__barra" style={{ width: `${ancho}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </figure>
  )
}
