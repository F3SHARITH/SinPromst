-- Venta cruzada GENERICA: sirve para cualquier negocio (no tiene productos escritos a mano).
-- 1. Busca las parejas de productos (A, B) que al menos 3 clientes compran juntos.
-- 2. Elige la pareja que deja MAS clientes que compran A seguido (2 dias o mas)
--    y NUNCA han llevado B: a ellos se les ofrece B.
-- Si ninguna pareja cumple, la consulta no devuelve filas y la accion no se muestra.
WITH compras AS (
    SELECT DISTINCT cliente_id, producto_id
    FROM ventas
    WHERE cliente_id <> ''
),
habitos AS (
    -- Cuantos dias distintos compro cada cliente cada producto
    SELECT cliente_id, producto_id,
           COUNT(DISTINCT CAST(fecha AS DATE)) AS dias,
           SUM(CAST(cantidad AS INTEGER)) AS unidades
    FROM ventas
    WHERE cliente_id <> ''
    GROUP BY cliente_id, producto_id
),
parejas AS (
    SELECT a.producto_id AS producto_base, b.producto_id AS producto_sugerido,
           COUNT(*) AS clientes_en_comun
    FROM compras a
    JOIN compras b ON a.cliente_id = b.cliente_id AND a.producto_id <> b.producto_id
    GROUP BY a.producto_id, b.producto_id
    HAVING COUNT(*) >= 3
),
oportunidades AS (
    -- Clientes fieles al producto A que no han probado B
    SELECT p.producto_base, p.producto_sugerido, p.clientes_en_comun, h.cliente_id, h.dias, h.unidades
    FROM parejas p
    JOIN habitos h ON h.producto_id = p.producto_base AND h.dias >= 2
    LEFT JOIN compras c ON c.cliente_id = h.cliente_id AND c.producto_id = p.producto_sugerido
    WHERE c.cliente_id IS NULL
),
mejor_pareja AS (
    SELECT producto_base, producto_sugerido
    FROM oportunidades
    GROUP BY producto_base, producto_sugerido, clientes_en_comun
    ORDER BY COUNT(*) DESC, clientes_en_comun DESC, producto_base, producto_sugerido
    LIMIT 1
)
SELECT
    o.cliente_id,
    c.nombre,
    o.dias AS dias_con_base,
    o.unidades AS unidades_base,
    pb.nombre AS producto_base,
    ps.nombre AS producto_sugerido,
    CAST(ps.precio AS BIGINT) AS plata_en_juego
FROM oportunidades o
JOIN mejor_pareja m ON m.producto_base = o.producto_base AND m.producto_sugerido = o.producto_sugerido
JOIN clientes c ON c.cliente_id = o.cliente_id
JOIN productos pb ON pb.producto_id = o.producto_base
JOIN productos ps ON ps.producto_id = o.producto_sugerido
ORDER BY o.dias DESC, o.cliente_id
LIMIT 10;
