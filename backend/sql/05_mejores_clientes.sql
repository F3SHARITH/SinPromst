-- Los 10 clientes que mas han gastado y aun no han comprado un producto
-- nuevo (primera venta dentro de los ultimos 7 dias de datos).
-- "hoy" lo agrega athena-negocio.mjs: la fecha real (o la ultima venta, en la demo).
WITH primera_venta AS (
    SELECT v.producto_id, MIN(CAST(v.fecha AS DATE)) AS fecha_primera_venta
    FROM ventas v
    GROUP BY v.producto_id
),
productos_nuevos AS (
    SELECT pv.producto_id
    FROM primera_venta pv
    CROSS JOIN hoy h
    WHERE pv.fecha_primera_venta >= DATE_ADD('day', -6, h.fecha_hoy)
),
gasto_clientes AS (
    SELECT cliente_id, SUM(CAST(total AS BIGINT)) AS total_gastado
    FROM ventas
    WHERE cliente_id <> ''   -- las ventas a "cliente ocasional" no tienen cliente
    GROUP BY cliente_id
),
top_10 AS (
    SELECT cliente_id, total_gastado
    FROM gasto_clientes
    ORDER BY total_gastado DESC, cliente_id
    LIMIT 10
)
SELECT
    c.cliente_id,
    c.nombre,
    c.telefono,
    t.total_gastado,
    pn.producto_id,
    p.nombre AS producto_nuevo,
    p.precio AS precio_producto_nuevo
FROM top_10 t
JOIN clientes c ON c.cliente_id = t.cliente_id
CROSS JOIN productos_nuevos pn
JOIN productos p ON p.producto_id = pn.producto_id
WHERE NOT EXISTS (
    SELECT 1
    FROM ventas v
    WHERE v.cliente_id = t.cliente_id
      AND v.producto_id = pn.producto_id
)
ORDER BY t.total_gastado DESC, c.cliente_id;
