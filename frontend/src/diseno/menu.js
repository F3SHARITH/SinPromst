// Módulos de la app y roles autorizados para verlos.
// Las funciones también se validan en la API; esto controla la navegación.
import {
  IconActivity, IconBolt, IconBrandWhatsapp, IconBuildingStore, IconBuildingWarehouse, IconCash, IconChartDots,
  IconFileSpreadsheet, IconHelpCircle, IconHome, IconLayoutDashboard, IconMessageReport,
  IconPackage, IconPlugConnected, IconShoppingBag, IconUsers, IconUsersGroup,
} from '@tabler/icons-react'

const NEGOCIO = ['administrador', 'colaborador']
const DUENO = ['administrador']
const EMPLEADO = ['colaborador']
const ADMIN = ['plataforma']

export const MODULOS = [
  { ruta: '/app', etiqueta: 'Inicio', icono: IconHome, roles: DUENO, grupo: 'negocio', enBarra: true, exacta: true },
  { ruta: '/app/caja', etiqueta: 'Caja', icono: IconCash, roles: NEGOCIO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/acciones', etiqueta: 'Acciones', icono: IconBolt, roles: DUENO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/asistente', etiqueta: 'Asistente', icono: IconBrandWhatsapp, roles: DUENO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/pedidos', etiqueta: 'Pedidos', icono: IconShoppingBag, roles: NEGOCIO, grupo: 'negocio' },
  { ruta: '/app/clientes', etiqueta: 'Clientes', icono: IconUsers, roles: DUENO, grupo: 'negocio' },
  { ruta: '/app/inventario', etiqueta: 'Inventario', icono: IconBuildingWarehouse, roles: EMPLEADO, grupo: 'negocio', enBarra: true },
  { ruta: '/app/adn', etiqueta: 'ADN de ventas', icono: IconChartDots, roles: DUENO, grupo: 'negocio' },
  { ruta: '/app/productos', etiqueta: 'Productos', icono: IconPackage, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/cargar-datos', etiqueta: 'Cargar datos', icono: IconFileSpreadsheet, roles: DUENO, grupo: 'administracion', oculto: true },
  { ruta: '/app/conectar-caja', etiqueta: 'Conectar mi caja', icono: IconPlugConnected, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/negocio', etiqueta: 'Mi negocio', icono: IconBuildingStore, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/equipo', etiqueta: 'Equipo', icono: IconUsersGroup, roles: DUENO, grupo: 'administracion' },
  { ruta: '/app/pqr', etiqueta: 'Ayuda y PQR', icono: IconHelpCircle, roles: NEGOCIO, grupo: 'ayuda' },
  { ruta: '/app/admin', etiqueta: 'Panel de control', icono: IconLayoutDashboard, roles: ADMIN, grupo: 'plataforma', enBarra: true, exacta: true },
  { ruta: '/app/negocios', etiqueta: 'Empresas clientes', icono: IconBuildingStore, roles: ADMIN, grupo: 'plataforma', enBarra: true, exacta: true },
  { ruta: '/app/admin/solicitudes', etiqueta: 'Por aprobar', roles: ADMIN, oculto: true },
  { ruta: '/app/admin/uso', etiqueta: 'Uso de la plataforma', icono: IconActivity, roles: ADMIN, grupo: 'plataforma', enBarra: true },
  { ruta: '/app/pqr-admin', etiqueta: 'PQR de clientes', icono: IconMessageReport, roles: ADMIN, grupo: 'plataforma', enBarra: true },
]

export function modulosPara(rol) {
  return MODULOS.filter((modulo) => modulo.roles.includes(rol) && !modulo.oculto)
}

export function puedeVer(rol, ruta) {
  const modulo = MODULOS.find((item) => item.ruta === ruta)
  return !modulo || modulo.roles.includes(rol)
}
