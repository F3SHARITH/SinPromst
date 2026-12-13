// =====================================================================
// SesionContexto.jsx · Comparte "quién está usando la app" con todas las pantallas
// ---------------------------------------------------------------------
// Cualquier componente puede hacer:  const { usuario, salir } = useSesion()
// usuario = { correo, grupos, rol: "administrador" | "colaborador" } o null
// =====================================================================

import { createContext, useContext, useState } from 'react'
import { leerSesion } from './almacen'
import * as cognito from './cognito'

const Contexto = createContext(null)

export function ProveedorSesion({ children }) {
  // Al abrir la app, se recupera la sesión si la pestaña ya tenía una
  const [usuario, setUsuario] = useState(() => {
    const sesion = leerSesion()
    return sesion ? { correo: sesion.correo, grupos: sesion.grupos, rol: sesion.rol } : null
  })

  const valor = {
    usuario,
    esAdministrador: usuario?.rol === 'administrador',
    async entrar(correo, clave) {
      setUsuario(await cognito.entrarConClave(correo, clave))
    },
    async entrarDemo(rol) {
      setUsuario(await cognito.entrarComoDemo(rol))
    },
    salir() {
      cognito.salir()
      setUsuario(null)
    },
  }

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSesion() {
  return useContext(Contexto)
}
