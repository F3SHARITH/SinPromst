// =====================================================================
// SesionContexto.jsx · Comparte "quién está usando la app" con todas las pantallas
// ---------------------------------------------------------------------
// Cualquier componente puede hacer:  const { usuario, perfil, salir } = useSesion()
// usuario = { correo, grupos, rol: "plataforma" | "administrador" | "colaborador" } o null
// perfil  = lo que responde GET /yo: negocio, si es demo y si aceptó los términos
// =====================================================================

import { createContext, useCallback, useContext, useState } from 'react'
import { leerSesion } from './almacen'
import * as cognito from './cognito'

const Contexto = createContext(null)
const CLAVE_TERMINOS_DEMO = 'vendemas_terminos_demo' // la demo es compartida: se recuerda solo en esta pestaña

export function ProveedorSesion({ children }) {
  // Al abrir la app, se recupera la sesión si la pestaña ya tenía una
  const [usuario, setUsuario] = useState(() => {
    const sesion = leerSesion()
    return sesion ? { correo: sesion.correo, grupos: sesion.grupos, rol: sesion.rol } : null
  })
  const [perfil, setPerfil] = useState(null)

  // Guarda el perfil; en la demo, la aceptación de términos vale para esta pestaña
  const actualizarPerfil = useCallback((datos) => {
    const aceptadaDemo = datos.es_demo && sessionStorage.getItem(CLAVE_TERMINOS_DEMO) === datos.terminos.version_vigente
    setPerfil({ ...datos, terminos: { ...datos.terminos, aceptada: datos.terminos.aceptada || aceptadaDemo } })
  }, [])

  const valor = {
    usuario,
    perfil,
    rol: usuario?.rol,
    esAdministrador: usuario?.rol === 'administrador',
    esColaborador: usuario?.rol === 'colaborador',
    esPlataforma: usuario?.rol === 'plataforma',
    actualizarPerfil,
    // Devuelve el usuario, o { reto: 'NUEVA_CLAVE', ... } si es su primer ingreso
    async entrar(correo, clave) {
      const resultado = await cognito.entrarConClave(correo, clave)
      if (!resultado.reto) setUsuario(resultado)
      return resultado
    },
    async crearClave(correo, session, nuevaClave) {
      setUsuario(await cognito.crearClaveNueva(correo, session, nuevaClave))
    },
    // Después de crear el negocio: el token nuevo trae el rol de dueño
    async renovarSesion() {
      setUsuario(await cognito.renovarSesion())
    },
    async entrarDemo(rol) {
      const nuevo = await cognito.entrarComoDemo(rol)
      setUsuario(nuevo)
      return nuevo // quien llama necesita su rol para saber a dónde ir
    },
    marcarTerminosDemo(version) {
      sessionStorage.setItem(CLAVE_TERMINOS_DEMO, version)
    },
    salir() {
      cognito.salir()
      setUsuario(null)
      setPerfil(null)
    },
  }

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSesion() {
  return useContext(Contexto)
}
