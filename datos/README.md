# datos/ · Datos de prueba (Sharith)

Datos **simulados** de una tienda ficticia ("Tienda Doña Carmen"), del **13 sep al 11 dic de 2026** (tarea **T2**).
Ningún nombre es real. "Hoy", para las consultas, es la **última fecha de ventas: 2026-12-11**.

| Archivo | Qué tiene | Columnas |
|---|---|---|
| `productos.csv` | 30 productos | `producto_id`, `nombre`, `categoria`, `costo`, `precio`, `inventario_actual` |
| `clientes.csv` | 150 clientes inventados | `cliente_id`, `nombre`, `barrio`, `fecha_registro` |
| `ventas.csv` | ~6.400 líneas (una fila por producto vendido) | `venta_id`, `fecha`, `dia_semana`, `cliente_id`, `producto_id`, `cantidad`, `precio_unitario`, `total`, `canal` |
| `chats.jsonl` | 200 chats de WhatsApp (un JSON por línea, como lo lee Athena) | `chat_id`, `cliente_id`, `fecha`, `minutos_primera_respuesta`, `envio_foto`, `objecion`, `compro`, `texto` |

## Scripts
```
uv run datos/generar_datos.py       # vuelve a crear los 4 archivos (siempre salen iguales: semilla fija)
uv run datos/comprobar_patrones.py  # muestra con números los 6 patrones sembrados
```

## Patrones sembrados (lo que deben encontrar las consultas)
| # | Patrón | Resultado actual |
|---|---|---|
| 1 | Gaseosa (`P001`) se vende el doble los sábados | 13,8 unidades por sábado vs 7,1 otros días · inventario 12 |
| 2 | Aceite 3 L (`P002`) quieto | 35 días sin vender · $90.000 quietos |
| 3 | Clientes que dejaron de venir | 10 clientes (C001 Laura P. a C010) |
| 4 | Pan (`P003`) sin queso (`P004`) | 8 clientes (C011 a C018) · el 65% de las compras con pan llevan queso |
| 5 | Top 10 sin el yogur nuevo (`P005`) | 0 de los 10 mejores clientes lo han probado |
| 6 | Chats | Responder en < 5 min vende 59% vs 19% (x3) · domicilio es la objeción n.º 1 (38%) · con foto 59% vs 24% |

💡 "Producto nuevo" = producto cuya **primera venta** fue en los últimos 7 días (el yogur llegó el 5 de diciembre).
