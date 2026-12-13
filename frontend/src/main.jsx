// main.jsx · Punto de entrada: carga fuentes y estilos, y dibuja la app
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Fuentes autoalojadas (no se pide nada a Google al cargar la página)
import '@fontsource/bricolage-grotesque/500.css'
import '@fontsource/figtree/400.css'
import '@fontsource/figtree/500.css'

import './estilos.css'          // estilos de las pantallas de Kevin (se rediseñan en la etapa 3)
import './estilos/tokens.css'   // colores, tipografía y movimiento
import './estilos/app.css'      // layout, menú y componentes comunes
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
