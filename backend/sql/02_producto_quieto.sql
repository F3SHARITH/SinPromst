-- Productos con inventario que no se venden hace al menos 21 dias.
-- "Hoy" es la ultima fecha presente en ventas, porque los datos son de prueba.
WITH hoy AS (
    SELECT MAX(CAST(fecha AS DATE)) AS fecha_hoy
    FROM ventas
)
SELECT
    p.producto_id,
    p.nombre,
    CAST(p.inventario_actual AS INTEGER) AS inventario_actual,
    CAST(p.costo AS BIGINT) * CAST(p.inventario_actual AS BIGINT) AS plata_quieta,
    MAX(CAST(v.fecha AS DATE)) AS ultima_venta,
    date_diff('day', MAX(CAST(v.fecha AS DATE)), h.fecha_hoy) AS dias_sin_vender
FROM productos p
LEFT JOIN ventas v ON v.producto_id = p.producto_id
CROSS JOIN hoy h
GROUP BY p.producto_id, p.nombre, p.inventario_actual, p.costo, h.fecha_hoy
HAVING MAX(CAST(v.fecha AS DATE)) IS NOT NULL
   AND date_diff('day', MAX(CAST(v.fecha AS DATE)), h.fecha_hoy) >= 21
ORDER BY plata_quieta DESC
LIMIT 3;
