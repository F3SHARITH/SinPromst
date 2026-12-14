// =====================================================================
// menu.js · Los módulos de la app y QUÉ ROL puede verlos
// ---------------------------------------------------------------------
// roles:   quién lo ve en el menú. Si alguien entra por la URL a un módulo
//          que no es de su rol, ve la pantalla "No tienes acceso".
//          (La seguridad de verdad está en la API: esto ordena la interfaz.)
// grupo:   "negocio" (el día a día) o "administracion" (lo del dueño)
// enBarra: aparece en la barra inferior del celular (máx. 4)
//
//   plataforma    = "Admin VendeMás": aprueba negocios (no ve ventas de nadie)
//   administrador = "Dueño del negocio": todo lo de SU negocio, también lo privado
//   colaborador   = "Empleado": vende, atiende y revisa inventario (sin cifras privadas)
// (Los nombres de Cognito no cambian; solo cómo se muestran. Ver docs/prompt-mejoras-v2.md)
// =====================================================================

import {
  IconBolt, IconBrandWhatsapp, IconBuildingStore, IconBuildingWarehouse, IconCash, IconChartDots, IconFileSpreadsheet,
  IconHelpCircle, IconHome, IconInbox, IconLayoutDashboard, IconMessageReport, IconPackage, IconPlugConnected, IconShoppingBag, IconUsers, IconUsersGroup,
} from '@tabler/icons-react'

const NEGOCIO = ['administrador', 'colaborador']
const DUENO = ['administrador']
const EMPLEADO = ['colaborador']

export const MODULOS = [
  { ruta: '/app', etiqueta: 'Inicio', icono: IconHome, roles: NEGOCIO, grupo: 'negocio', enBarra: true, exacta: true },
  { ruta: '/app/caja', etiqueta: 'Caja', icono: IconCash, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/acciones', etiqueta: 'Acciones', icono: IconBolt, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/asistente', etiqueta: 'Asistente', icono: IconBrandWhatsapp, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/pedidos', etiqueta: 'Pedidos', icono: IconShoppingBag, roles: NEGOCIO, grupo: 'negocio' },
  { ruta: '/app/clientes', etiqueta: 'Clientes', icono: IconUsers, roles: NEGOCIO, grupo: 'negocio' },
  { ruta: '/app/inventario', etiqueta: 'Inventario', icono: IconBuildingWarehouse, roles: EMPLEADO, grupo: 'negocio' },
  { ruta: '/app/adn', etiqueta: 'ADN de ventas', icono: IconChartDots, roles: DUENO, grupo: 'negocio' },
  { ruta: '/app/productos', etiqueta: 'Productos', icono: IconPackage, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/cargar-datos', etiqueta: 'Cargar datos', icono: IconFileSpreadsheet, roles: DUENO, grupo: 'administracion', oculto: true },
  { ruta: '/app/conectar-caja', etiqueta: 'Conectar mi caja', icono: IconPlugConnected, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/negocio', etiqueta: 'Mi negocio', icono: IconBuildingStore, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/equipo', etiqueta: 'Equipo', icono: IconUsersGroup, roles: DUENO, grupo: 'administracion' },
  // Ayuda y PQR: al final, para dueño y empleado
  { ruta: '/app/pqr', etiqueta: 'Ayuda y PQR', icono: IconHelpCircle, roles: NEGOCIO, grupo: 'ayuda' },
  // Consola del Admin VendeMás: controla la plataforma (no ve ningún módulo de negocio)
  { ruta: '/app/admin', etiqueta: 'Panel', icono: IconLayoutDashboard, roles: ['plataforma'], grupo: 'plataforma', enBarra: true, exacta: true },
  { ruta: '/app/admin/solicitudes', etiqueta: 'Solicitudes', icono: IconInbox, roles: ['plataforma'], grupo: 'plataforma', enBarra: true },
  { ruta: '/app/negocios', etiqueta: 'Negocios', icono: IconBuildingWarehouse, roles: ['plataforma'], grupo: 'plataforma', enBarra: true, exacta: true },
  { ruta: '/app/pqr-admin', etiqueta: 'PQR', icono: IconMessageReport, roles: ['plataforma'], grupo: 'plataforma', enBarra: true },
]

// Módulos que puede ver un rol
export function modulosPara(rol) {
  return MODULOS.filter((modulo) => !modulo.oculto && modulo.roles.includes(rol))
}

// ¿Puede este rol abrir esta ruta? (para el "portero" de cada pantalla)
export function puedeVer(rol, ruta) {
  const modulo = MODULOS.find((m) => m.ruta === ruta)
  return !modulo || modulo.roles.includes(rol)
}
