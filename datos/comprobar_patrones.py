# =====================================================================
# comprobar_patrones.py · Revisa que los datos de prueba tengan los
# 6 patrones sembrados (tarea T2). Sirve también para la sustentación:
# muestra con números qué debe encontrar cada consulta de Harold.
#
# Cómo ejecutarlo (desde la raíz del repositorio):
#   uv run datos/comprobar_patrones.py
# =====================================================================

import csv
import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
CARPETA = Path(__file__).parent

ventas = list(csv.DictReader(open(CARPETA / "ventas.csv", encoding="utf-8")))
productos = {p["producto_id"]: p for p in csv.DictReader(open(CARPETA / "productos.csv", encoding="utf-8"))}
clientes = {c["cliente_id"]: c for c in csv.DictReader(open(CARPETA / "clientes.csv", encoding="utf-8"))}
chats = [json.loads(linea) for linea in open(CARPETA / "chats.jsonl", encoding="utf-8")]
hoy = max(date.fromisoformat(v["fecha"]) for v in ventas)
print(f"'Hoy' (última fecha de ventas): {hoy}\n")

# 1. Gaseosa: unidades promedio por día de la semana
unidades = defaultdict(int)
dias = defaultdict(set)
for v in ventas:
    dias[v["dia_semana"]].add(v["fecha"])
    if v["producto_id"] == "P001":
        unidades[v["dia_semana"]] += int(v["cantidad"])
sabado = unidades["sábado"] / len(dias["sábado"])
otros = sum(unidades[d] for d in dias if d != "sábado") / sum(len(dias[d]) for d in dias if d != "sábado")
print(f"1. Gaseosa: {sabado:.1f} unidades por sábado vs {otros:.1f} otros días "
      f"(x{sabado / otros:.1f}). Inventario: {productos['P001']['inventario_actual']}")

# 2. Aceite de 3 L: días sin vender y plata quieta
ultima = max(date.fromisoformat(v["fecha"]) for v in ventas if v["producto_id"] == "P002")
p = productos["P002"]
print(f"2. Aceite 3 L: última venta {ultima} ({(hoy - ultima).days} días sin vender). "
      f"Plata quieta: ${int(p['costo']) * int(p['inventario_actual']):,}".replace(",", "."))

# 3. Clientes perdidos: llevan más del doble de su frecuencia sin volver
visitas = defaultdict(set)
for v in ventas:
    visitas[v["cliente_id"]].add(date.fromisoformat(v["fecha"]))
perdidos = []
for cid, fechas in visitas.items():
    f = sorted(fechas)
    if len(f) < 3:
        continue
    frecuencia = (f[-1] - f[0]).days / (len(f) - 1)
    if (hoy - f[-1]).days > 2 * frecuencia:
        perdidos.append((cid, clientes[cid]["nombre"], round(frecuencia), (hoy - f[-1]).days))
print(f"3. Clientes perdidos: {len(perdidos)} → " +
      ", ".join(f"{n} (cada {fr} días, {d} sin volver)" for _, n, fr, d in sorted(perdidos)[:3]) + "…")

# 4. Pan sin queso
compran = defaultdict(set)
for v in ventas:
    compran[v["cliente_id"]].add(v["producto_id"])
pan_sin_queso = [c for c, ps in compran.items() if "P003" in ps and "P004" not in ps]
canastas = defaultdict(set)
for v in ventas:
    canastas[(v["fecha"], v["cliente_id"])].add(v["producto_id"])
con_pan = [c for c in canastas.values() if "P003" in c]
con_pan_y_queso = [c for c in con_pan if "P004" in c]
print(f"4. Clientes que llevan pan y nunca queso: {len(pan_sin_queso)}. "
      f"En general, {100 * len(con_pan_y_queso) // len(con_pan)}% de las compras con pan llevan queso")

# 5. Top 10 clientes y el yogur nuevo
gasto = defaultdict(int)
for v in ventas:
    gasto[v["cliente_id"]] += int(v["total"])
top10 = sorted(gasto, key=gasto.get, reverse=True)[:10]
top_con_yogur = [c for c in top10 if "P005" in compran[c]]
con_yogur = [c for c, ps in compran.items() if "P005" in ps]
print(f"5. Top 10 que ya probaron el yogur nuevo: {len(top_con_yogur)} "
      f"(lo han comprado {len(con_yogur)} clientes en total)")

# 6. Chats: tasa de venta por tiempo de respuesta, objeciones y fotos
def tasa(grupo):
    return round(100 * sum(c["compro"] for c in grupo) / len(grupo)) if grupo else 0

rapido = [c for c in chats if c["minutos_primera_respuesta"] < 5]
medio = [c for c in chats if 5 <= c["minutos_primera_respuesta"] <= 30]
lento = [c for c in chats if c["minutos_primera_respuesta"] > 30]
print(f"6. Chats que terminan en venta: <5 min {tasa(rapido)}% · 5-30 min {tasa(medio)}% · "
      f">30 min {tasa(lento)}% (rápido vende x{tasa(rapido) / max(tasa(lento), 1):.1f})")
perdidas = [c for c in chats if not c["compro"]]
conteo = defaultdict(int)
for c in perdidas:
    conteo[c["objecion"]] += 1
print("   Objeciones en ventas perdidas: " +
      ", ".join(f"{k} {100 * n // len(perdidas)}%" for k, n in sorted(conteo.items(), key=lambda x: -x[1])))
print(f"   Con foto venden {tasa([c for c in chats if c['envio_foto']])}% vs sin foto "
      f"{tasa([c for c in chats if not c['envio_foto']])}%")
