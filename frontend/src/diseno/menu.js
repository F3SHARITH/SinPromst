// =====================================================================
// menu.js · Los módulos de la app y quién puede verlos
// ---------------------------------------------------------------------
// soloAdmin: true  -> el colaborador no lo ve en el menú y, si entra por
//                     la URL, ve la pantalla "No tienes acceso".
// enBarra: true    -> aparece en la barra inferior del celular (máx. 4)
// =====================================================================

import {
  IconBolt, IconBrandWhatsapp, IconBuildingStore, IconChartDots, IconHome, IconUpload, IconUsers, IconUsersGroup,
} from '@tabler/icons-react'

export const MODULOS = [
  { ruta: '/app', etiqueta: 'Inicio', icono: IconHome, enBarra: true, exacta: true },
  { ruta: '/app/acciones', etiqueta: 'Acciones', icono: IconBolt, enBarra: true },
  { ruta: '/app/asistente', etiqueta: 'Asistente', icono: IconBrandWhatsapp, enBarra: true },
  { ruta: '/app/adn', etiqueta: 'ADN de ventas', icono: IconChartDots, enBarra: true },
  { ruta: '/app/clientes', etiqueta: 'Clientes', icono: IconUsers },
  { ruta: '/app/subir-ventas', etiqueta: 'Subir ventas', icono: IconUpload, soloAdmin: true },
  { ruta: '/app/negocio', etiqueta: 'Mi negocio', icono: IconBuildingStore, soloAdmin: true },
  { ruta: '/app/equipo', etiqueta: 'Equipo', icono: IconUsersGroup, soloAdmin: true },
]

// Módulos que puede ver un rol
export function modulosPara(esAdministrador) {
  return MODULOS.filter((modulo) => esAdministrador || !modulo.soloAdmin)
}
