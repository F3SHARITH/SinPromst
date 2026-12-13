import { useState } from 'react'
import { usaDatosDeEjemplo } from './api'
import AccionesHoy from './paginas/AccionesHoy'
import Adn from './paginas/Adn'
import AnalizarChat from './paginas/AnalizarChat'

const pantallas = [
  { id: 'acciones', etiqueta: 'Acciones de hoy', componente: AccionesHoy },
  { id: 'adn', etiqueta: 'ADN de tus ventas', componente: Adn },
  { id: 'chat', etiqueta: 'Analiza un chat', componente: AnalizarChat },
]

export default function App() {
  const [pantalla, setPantalla] = useState('acciones')
  const PantallaActiva = pantallas.find((item) => item.id === pantalla).componente

  return (
    <div className="App">
      <header className="encabezado">
        <a className="marca" href="/" aria-label="VendeMás, inicio">
          Vende<span>Más</span>
        </a>
        <p className="encabezado__lema">Pequeños pasos, grandes ventas</p>
      </header>
      {usaDatosDeEjemplo() && (
        <p className="aviso-modo" role="status">
          Estás viendo datos de ejemplo. Configura <code>VITE_API_URL</code> para conectar la API.
        </p>
      )}
      <nav className="navegacion" aria-label="Navegación principal">
        {pantallas.map((item) => (
          <button
            aria-current={pantalla === item.id ? 'page' : undefined}
            className={`navegacion__boton${pantalla === item.id ? ' activo' : ''}`}
            key={item.id}
            onClick={() => setPantalla(item.id)}
            type="button"
          >
            {item.etiqueta}
          </button>
        ))}
      </nav>
      <main className="contenido">
        <PantallaActiva />
      </main>
      <footer className="pie-pagina">VendeMás · Más claridad para vender mejor.</footer>
    </div>
  )
}
