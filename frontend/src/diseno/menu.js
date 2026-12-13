// =====================================================================
// menu.js · Los módulos de la app y QUÉ ROL puede verlos
// ---------------------------------------------------------------------
// roles:   quién lo ve en el menú. Si alguien entra por la URL a un módulo
//          que no es de su rol, ve la pantalla "No tienes acceso".
//          (La seguridad de verdad está en la API: esto ordena la interfaz.)
// grupo:   "negocio" (el día a día) o "administracion" (lo del dueño)
// enBarra: aparece en la barra inferior del celular (máx. 4)
//
//   plataforma    = equipo VendeMás: solo aprueba negocios
//   administrador = dueño del negocio: todo lo de SU negocio
//   colaborador   = empleado: vende en la Caja y atiende (sin cifras de plata)
// =====================================================================

import {
  IconBolt, IconBrandWhatsapp, IconBuildingStore, IconBuildingWarehouse, IconCash, IconChartDots, IconFileSpreadsheet,
  IconHome, IconPackage, IconUsers, IconUsersGroup,
} from '@tabler/icons-react'

const NEGOCIO = ['administrador', 'colaborador']
const DUENO = ['administrador']

export const MODULOS = [
  { ruta: '/app', etiqueta: 'Inicio', icono: IconHome, roles: NEGOCIO, grupo: 'negocio', enBarra: true, exacta: true },
  { ruta: '/app/caja', etiqueta: 'Caja', icono: IconCash, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/acciones', etiqueta: 'Acciones', icono: IconBolt, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/asistente', etiqueta: 'Asistente', icono: IconBrandWhatsapp, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/clientes', etiqueta: 'Clientes', icono: IconUsers, roles: NEGOCIO, grupo: 'negocio' },
  { ruta: '/app/adn', etiqueta: 'ADN de ventas', icono: IconChartDots, roles: DUENO, grupo: 'negocio' },
  { ruta: '/app/productos', etiqueta: 'Productos', icono: IconPackage, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/cargar-datos', etiqueta: 'Cargar datos', icono: IconFileSpreadsheet, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/negocio', etiqueta: 'Mi negocio', icono: IconBuildingStore, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/equipo', etiqueta: 'Equipo', icono: IconUsersGroup, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/negocios', etiqueta: 'Negocios', icono: IconBuildingWarehouse, roles: ['plataforma'], grupo: 'plataforma', enBarra: true, exacta: true },
]

// Módulos que puede ver un rol
export function modulosPara(rol) {
  return MODULOS.filter((modulo) => modulo.roles.includes(rol))
}

// ¿Puede este rol abrir esta ruta? (para el "portero" de cada pantalla)
export function puedeVer(rol, ruta) {
  const modulo = MODULOS.find((m) => m.ruta === ruta)
  return !modulo || modulo.roles.includes(rol)
}
