// iconos.js · Un ícono y un color para cada tipo de acción (los 5 tipos del contrato)
import { IconBoxOff, IconGift, IconPackage, IconPlus, IconRefresh } from '@tabler/icons-react'

export const ESTILO_POR_TIPO = {
  producto_se_agota: { icono: IconPackage, tono: 'naranja' },
  cliente_perdido: { icono: IconRefresh, tono: 'verde' },
  producto_quieto: { icono: IconBoxOff, tono: 'gris' },
  venta_cruzada: { icono: IconPlus, tono: 'verde' },
  mejores_clientes: { icono: IconGift, tono: 'naranja' },
}

export const pesos = (valor) => `$${Math.round(Number(valor) || 0).toLocaleString('es-CO')}`
