// =====================================================================
// Avisos.jsx · Mensajes cortos que aparecen abajo y se van solos ("toasts")
// ---------------------------------------------------------------------
// Uso en cualquier pantalla:  const avisar = useAviso();  avisar('Mensaje copiado')
// Se muestra 2,5 s. role="status" hace que los lectores de pantalla lo lean.
// =====================================================================

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { IconCircleCheck } from '@tabler/icons-react'

const Contexto = createContext(() => {})

export function ProveedorAvisos({ children }) {
  const [aviso, setAviso] = useState(null)
  const reloj = useRef(null)

  const avisar = useCallback((texto) => {
    clearTimeout(reloj.current)
    setAviso({ texto, id: Date.now() }) // el id nuevo repite la animación aunque el texto sea igual
    reloj.current = setTimeout(() => setAviso(null), 2500)
  }, [])

  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {aviso && (
          <p className="aviso-flotante" key={aviso.id}>
            <IconCircleCheck size={18} stroke={1.75} aria-hidden="true" /> {aviso.texto}
          </p>
        )}
      </div>
    </Contexto.Provider>
  )
}

export function useAviso() {
  return useContext(Contexto)
}
