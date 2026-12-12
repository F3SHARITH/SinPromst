-- Clientes que han comprado pan tajado (P003) pero nunca queso campesino (P004).
-- El valor potencial se estima con una unidad del queso por cliente.
WITH queso AS (
    SELECT CAST(precio AS BIGINT) AS precio_queso
    FROM productos
    WHERE producto_id = 'P004'
),
compras_cliente AS (
    SELECT
        cliente_id,
        COUNT(DISTINCT IF(producto_id = 'P003', CAST(fecha AS DATE), NULL)) AS dias_con_pan,
        SUM(IF(producto_id = 'P003', CAST(cantidad AS INTEGER), 0)) AS unidades_pan,
        SUM(IF(producto_id = 'P004', 1, 0)) AS compras_queso
    FROM ventas
    GROUP BY cliente_id
)
SELECT
    c.cliente_id,
    c.nombre,
    cc.dias_con_pan,
    cc.unidades_pan,
    q.precio_queso AS plata_en_juego
FROM compras_cliente cc
JOIN clientes c ON c.cliente_id = cc.cliente_id
CROSS JOIN queso q
WHERE cc.dias_con_pan > 0
  AND cc.compras_queso = 0
ORDER BY cc.dias_con_pan DESC, c.cliente_id
LIMIT 10;
