# =====================================================================
# generar_datos.py · Datos de prueba de VendeMás (tarea T2)
# ---------------------------------------------------------------------
# Crea los datos SIMULADOS de una tienda de barrio ficticia
# ("Tienda Doña Carmen") durante 90 días:
#   - productos.csv  -> productos, costo, precio e inventario
#   - clientes.csv   -> clientes inventados
#   - ventas.csv     -> cada producto vendido (una fila por producto)
#   - chats.jsonl    -> conversaciones de WhatsApp de prueba
#
# Los datos tienen PATRONES SEMBRADOS a propósito, para que las
# consultas de Harold los encuentren:
#   1. La gaseosa se vende el doble los sábados y el inventario no alcanza.
#   2. El aceite de 3 L no se vende hace 5 semanas (plata quieta).
#   3. 10 clientes que venían cada 15 días dejaron de venir (ej.: Laura P.).
#   4. 8 clientes compran pan pero NUNCA queso (el resto casi siempre lleva los dos).
#   5. Los 10 mejores clientes no han probado el yogur nuevo.
#   6. En los chats: responder rápido vende ~3 veces más, la objeción n.º 1
#      es el domicilio y mandar foto ayuda a cerrar la venta.
#
# Ningún nombre es real. Se usa una "semilla" fija para que, cada vez
# que alguien ejecute el script, salgan exactamente los mismos datos.
#
# Cómo ejecutarlo (desde la raíz del repositorio):
#   uv run datos/generar_datos.py      (o: python datos/generar_datos.py)
# =====================================================================

import csv
import sys
import json
import random
from datetime import date, timedelta
from pathlib import Path

random.seed(2026)  # semilla fija: siempre los mismos datos
sys.stdout.reconfigure(encoding="utf-8")  # para que se vean las tildes en la terminal de Windows

CARPETA = Path(__file__).parent
HOY = date(2026, 12, 11)           # último día con ventas ("hoy" para las consultas)
INICIO = HOY - timedelta(days=89)  # 90 días de historia
DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]

# Fechas clave de los patrones
ULTIMA_VENTA_ACEITE = HOY - timedelta(days=35)   # 5 semanas sin vender aceite de 3 L
LLEGADA_YOGUR = HOY - timedelta(days=6)          # el yogur nuevo llegó hace una semana


# ---------------------------------------------------------------------
# 1. PRODUCTOS
# (id, nombre, categoría, costo, precio, inventario actual)
# ---------------------------------------------------------------------
PRODUCTOS = [
    ("P001", "Gaseosa 1.5 L", "Bebidas", 3000, 4500, 12),
    ("P002", "Aceite 3 L", "Despensa", 22500, 32000, 4),
    ("P003", "Pan tajado", "Panadería", 3500, 5000, 20),
    ("P004", "Queso campesino", "Lácteos", 4500, 6500, 15),
    ("P005", "Yogur griego (nuevo)", "Lácteos", 2800, 4200, 30),
    ("P006", "Café molido 250 g", "Despensa", 7000, 9800, 18),
    ("P007", "Arroz 1 kg", "Despensa", 3200, 4200, 60),
    ("P008", "Leche 1 L", "Lácteos", 3100, 4000, 40),
    ("P009", "Huevos x 12", "Huevos", 9000, 12000, 25),
    ("P010", "Azúcar 1 kg", "Despensa", 3400, 4500, 30),
    ("P011", "Panela", "Despensa", 2500, 3500, 35),
    ("P012", "Frijol 500 g", "Despensa", 4200, 5800, 20),
    ("P013", "Lenteja 500 g", "Despensa", 2900, 4000, 22),
    ("P014", "Pasta 500 g", "Despensa", 2300, 3200, 30),
    ("P015", "Atún en lata", "Despensa", 4800, 6500, 24),
    ("P016", "Salchichas x 10", "Carnes frías", 6500, 8900, 15),
    ("P017", "Jamón 250 g", "Carnes frías", 5800, 7900, 12),
    ("P018", "Mantequilla", "Lácteos", 4000, 5500, 14),
    ("P019", "Arepas x 5", "Panadería", 2600, 3800, 25),
    ("P020", "Pan francés", "Panadería", 1800, 2800, 30),
    ("P021", "Papas fritas", "Mecato", 1500, 2500, 40),
    ("P022", "Galletas", "Mecato", 1800, 2800, 35),
    ("P023", "Chocolatina", "Mecato", 1200, 2000, 50),
    ("P024", "Agua 600 ml", "Bebidas", 900, 1800, 48),
    ("P025", "Jugo en caja 1 L", "Bebidas", 3200, 4600, 20),
    ("P026", "Cerveza lata", "Bebidas", 2300, 3500, 48),
    ("P027", "Detergente 1 kg", "Aseo", 8000, 11000, 14),
    ("P028", "Jabón de loza", "Aseo", 2600, 3800, 20),
    ("P029", "Papel higiénico x 4", "Aseo", 5200, 7200, 18),
    ("P030", "Crema dental", "Aseo", 3900, 5500, 16),
]
PRECIO = {p[0]: p[4] for p in PRODUCTOS}

# Productos "de todos los días" que se eligen al azar en cada compra
# (sin gaseosa, aceite, pan, queso, yogur ni café, que tienen reglas propias)
PRODUCTOS_COMUNES = [p[0] for p in PRODUCTOS if p[0] not in
                     ("P001", "P002", "P003", "P004", "P005", "P006")]


# ---------------------------------------------------------------------
# 2. CLIENTES (150, todos inventados: nombre + inicial del apellido)
# ---------------------------------------------------------------------
NOMBRES = ["Laura", "Andrés", "María", "Jorge", "Paola", "Carlos", "Diana", "Luis", "Sandra",
           "Felipe", "Natalia", "Camilo", "Juliana", "Óscar", "Valentina", "Ricardo", "Marcela",
           "Daniel", "Catalina", "Hernán", "Lina", "Mauricio", "Gloria", "Sebastián", "Claudia",
           "Fernando", "Adriana", "Esteban", "Patricia", "Julián", "Ángela", "Germán", "Carolina",
           "Iván", "Liliana", "Wilson", "Mónica", "Alejandro", "Yolanda", "Santiago"]
INICIALES = list("ABCDEFGHIJKLMNOPRSTUVZ")
BARRIOS = ["La Esperanza", "San José", "El Prado", "Villa Nueva", "Las Flores", "Santa Rita"]

clientes = []
usados = set()
for i in range(1, 151):
    cliente_id = f"C{i:03d}"
    if i == 1:
        nombre = "Laura P."  # la cliente del ejemplo del contrato
    else:
        nombre = f"{random.choice(NOMBRES)} {random.choice(INICIALES)}."
        while nombre in usados:
            nombre = f"{random.choice(NOMBRES)} {random.choice(INICIALES)}."
    usados.add(nombre)
    registro = INICIO - timedelta(days=random.randint(30, 600))
    clientes.append({"cliente_id": cliente_id, "nombre": nombre,
                     "barrio": random.choice(BARRIOS), "fecha_registro": registro.isoformat()})

ids = [c["cliente_id"] for c in clientes]

# Grupos especiales de clientes (patrones 3 y 4)
CLIENTES_PERDIDOS = ids[0:10]     # C001 (Laura P.) a C010: venían cada 15 días y dejaron de venir
CLIENTES_PAN_SIN_QUESO = ids[10:18]  # C011 a C018: llevan pan pero nunca queso

# Cada cliente tiene una frecuencia (cada cuántos días viene) y un canal preferido
frecuencia = {}
for cid in ids:
    if cid in CLIENTES_PERDIDOS:
        frecuencia[cid] = 15
    elif cid in CLIENTES_PAN_SIN_QUESO:
        frecuencia[cid] = random.randint(4, 7)
    else:
        frecuencia[cid] = random.choice([3, 4, 5, 6, 7, 8, 10, 12, 14])


# ---------------------------------------------------------------------
# 3. VISITAS: qué días viene cada cliente
# ---------------------------------------------------------------------
def visitas_de(cid):
    """Devuelve la lista de fechas en que el cliente compra."""
    fechas = []
    dia = INICIO + timedelta(days=random.randint(0, frecuencia[cid] - 1))
    # Los clientes perdidos dejan de venir entre 33 y 45 días antes de "hoy"
    # (más del doble de su frecuencia de 15 días)
    fin = HOY - timedelta(days=random.randint(33, 45)) if cid in CLIENTES_PERDIDOS else HOY
    while dia <= fin:
        fechas.append(dia)
        salto = frecuencia[cid] + random.randint(-1, 1)  # pequeña variación (±1 día)
        dia += timedelta(days=max(1, salto))
    return fechas


# ---------------------------------------------------------------------
# 4. VENTAS: qué lleva el cliente en cada visita
# ---------------------------------------------------------------------
ventas = []          # filas finales de ventas.csv
contador = [0]       # para numerar venta_id


def agregar_linea(fecha, cid, producto_id, cantidad, canal):
    contador[0] += 1
    ventas.append({
        "venta_id": f"V{contador[0]:06d}",
        "fecha": fecha.isoformat(),
        "dia_semana": DIAS_SEMANA[fecha.weekday()],
        "cliente_id": cid,
        "producto_id": producto_id,
        "cantidad": cantidad,
        "precio_unitario": PRECIO[producto_id],
        "total": cantidad * PRECIO[producto_id],
        "canal": canal,
    })


canasta_por_visita = []  # (fecha, cliente, canal): se usa luego para el yogur
ya_llevo_queso = set()   # clientes que ya compraron queso al menos una vez

for cid in ids:
    for fecha in visitas_de(cid):
        canal = "whatsapp" if random.random() < 0.30 else "local"
        canasta_por_visita.append((fecha, cid, canal))
        es_sabado = fecha.weekday() == 5

        # 4.1 Productos comunes (1 a 3 al azar)
        for producto_id in random.sample(PRODUCTOS_COMUNES, random.randint(1, 3)):
            agregar_linea(fecha, cid, producto_id, random.randint(1, 2), canal)

        # 4.2 Patrón 1: la gaseosa se vende el DOBLE los sábados
        #     (el doble de probabilidad = el doble de unidades; el inventario de 12 no alcanza)
        if random.random() < (0.60 if es_sabado else 0.30):
            agregar_linea(fecha, cid, "P001", 1, canal)

        # 4.3 Patrón 2: el aceite de 3 L se vendía... hasta hace 5 semanas
        if fecha <= ULTIMA_VENTA_ACEITE and random.random() < 0.06:
            agregar_linea(fecha, cid, "P002", 1, canal)

        # 4.4 Patrón 3: Laura P. siempre lleva café; los demás a veces
        if cid == "C001" or random.random() < 0.10:
            agregar_linea(fecha, cid, "P006", 1, canal)

        # 4.5 Patrón 4: pan y queso van juntos... menos para 8 clientes
        if cid in CLIENTES_PAN_SIN_QUESO:
            if random.random() < 0.85:
                agregar_linea(fecha, cid, "P003", 1, canal)      # pan, nunca queso
        elif random.random() < 0.35:
            agregar_linea(fecha, cid, "P003", 1, canal)          # pan
            # La primera vez que lleva pan siempre lleva queso (así ningún otro cliente
            # queda "sin queso" por casualidad); las siguientes, 7 de cada 10 veces
            if cid not in ya_llevo_queso or random.random() < 0.70:
                agregar_linea(fecha, cid, "P004", 1, canal)      # + queso
                ya_llevo_queso.add(cid)

# 4.6 Patrón 5: el yogur nuevo lo compran clientes que NO están entre los que más gastan.
#     Se excluyen los 15 primeros (y no solo 10) para que, al sumar el yogur,
#     ningún comprador de yogur se "cuele" en el top 10.
gasto = {}
for v in ventas:
    gasto[v["cliente_id"]] = gasto.get(v["cliente_id"], 0) + v["total"]
TOP_15 = set(sorted(gasto, key=gasto.get, reverse=True)[:15])

for fecha, cid, canal in canasta_por_visita:
    if fecha >= LLEGADA_YOGUR and cid not in TOP_15 and random.random() < 0.30:
        agregar_linea(fecha, cid, "P005", 1, canal)

# Ordenar por fecha y volver a numerar, para que el archivo se lea en orden
ventas.sort(key=lambda v: (v["fecha"], v["cliente_id"], v["producto_id"]))
for n, v in enumerate(ventas, start=1):
    v["venta_id"] = f"V{n:06d}"


# ---------------------------------------------------------------------
# 5. CHATS DE WHATSAPP (200, patrón 6)
# ---------------------------------------------------------------------
PEDIDOS = ["¿tienen arroz?", "¿me manda 2 leches?", "¿hay huevos?", "¿tienen pan tajado?",
           "¿me fía una gaseosa?", "¿cuánto vale el aceite grande?", "¿tienen queso campesino?",
           "¿me trae detergente?", "¿hay café?", "¿tienen atún?"]
OBJECIONES_TEXTO = {
    "domicilio": "Uy, ¿2.000 el domicilio? Muy caro, mejor voy yo después",
    "precio": "Está más caro que en el supermercado, gracias",
    "tiempo_de_respuesta": "Ya compré en otro lado, gracias",
    "no_hay_producto": "Ah bueno, entonces no, gracias",
}


def respuesta_texto(minutos):
    """Cómo se ve en el chat el tiempo que tardó la tienda en responder."""
    if minutos < 60:
        return f"(responde {minutos} min después)"
    return f"(responde {minutos // 60} h después)"


chats = []
for n in range(1, 201):
    cid = random.choice(ids)
    fecha = INICIO + timedelta(days=random.randint(0, 89))

    # 5.1 Tiempo de respuesta: 40% rápido, 35% medio, 25% lento
    tramo = random.choices(["rapido", "medio", "lento"], weights=[40, 35, 25])[0]
    if tramo == "rapido":
        minutos, prob_compra = random.randint(1, 4), 0.60
    elif tramo == "medio":
        minutos, prob_compra = random.randint(5, 30), 0.32
    else:
        minutos, prob_compra = random.randint(31, 180), 0.20
    compro = random.random() < prob_compra

    # 5.2 Mandar foto ayuda: es más común en los chats que terminan en venta
    envio_foto = random.random() < (0.56 if compro else 0.27)

    # 5.3 Objeción (solo si no compró). El domicilio es la n.º 1
    if compro:
        objecion = "ninguna"
    elif tramo == "lento" and random.random() < 0.55:
        objecion = "tiempo_de_respuesta"
    else:
        objecion = random.choices(["domicilio", "precio", "no_hay_producto"], weights=[52, 30, 18])[0]

    # 5.4 Texto del chat (corto y con lenguaje de barrio)
    lineas = [f"Cliente: Hola, buenas {random.choice(PEDIDOS)}",
              f"Tienda: {respuesta_texto(minutos)} Sí señor(a), claro que sí"]
    if envio_foto:
        lineas.append("Tienda: [foto del producto] Mire, este es")
    if compro:
        lineas += ["Cliente: Listo, me lo manda por favor", "Tienda: Ya va en camino 🛵"]
    else:
        if objecion == "domicilio":
            lineas.append("Tienda: El domicilio vale 2.000")
        if objecion == "no_hay_producto":
            lineas[1] = f"Tienda: {respuesta_texto(minutos)} Uy no, se nos acabó"
        lineas.append(f"Cliente: {OBJECIONES_TEXTO[objecion]}")

    chats.append({"chat_id": f"CH{n:03d}", "cliente_id": cid, "fecha": fecha.isoformat(),
                  "minutos_primera_respuesta": minutos, "envio_foto": envio_foto,
                  "objecion": objecion, "compro": compro, "texto": "\n".join(lineas)})

chats.sort(key=lambda c: c["fecha"])


# ---------------------------------------------------------------------
# 6. GUARDAR LOS ARCHIVOS
# ---------------------------------------------------------------------
def guardar_csv(nombre, filas, columnas):
    with open(CARPETA / nombre, "w", newline="", encoding="utf-8") as f:
        escritor = csv.DictWriter(f, fieldnames=columnas)
        escritor.writeheader()
        escritor.writerows(filas)


guardar_csv("productos.csv",
            [dict(zip(["producto_id", "nombre", "categoria", "costo", "precio", "inventario_actual"], p))
             for p in PRODUCTOS],
            ["producto_id", "nombre", "categoria", "costo", "precio", "inventario_actual"])
guardar_csv("clientes.csv", clientes, ["cliente_id", "nombre", "barrio", "fecha_registro"])
guardar_csv("ventas.csv", ventas, ["venta_id", "fecha", "dia_semana", "cliente_id", "producto_id",
                                   "cantidad", "precio_unitario", "total", "canal"])

# Athena lee JSON con UN objeto por línea (formato "JSON Lines")
with open(CARPETA / "chats.jsonl", "w", encoding="utf-8") as f:
    for chat in chats:
        f.write(json.dumps(chat, ensure_ascii=False) + "\n")

print(f"Listo: {len(PRODUCTOS)} productos, {len(clientes)} clientes, "
      f"{len(ventas)} líneas de venta y {len(chats)} chats ({INICIO} a {HOY}).")
