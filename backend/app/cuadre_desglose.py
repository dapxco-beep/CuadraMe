"""Desglose de un mes que no cuadra: DE DÓNDE sale cada peso de la diferencia. Pura (no toca la base).

La diferencia del mes es  dif = (lo que cambió el saldo según el banco) − (lo que cambió según tus movimientos).
Si se empareja cada línea leída del extracto con un movimiento del periodo, esa diferencia se reparte en cinco montones
que POR CONSTRUCCIÓN suman exactamente `dif`, así que nunca queda un «no sé» escondido:

  falta       línea del extracto sin movimiento tuyo                      +línea
  sobra       movimiento tuyo del periodo sin línea en el extracto        −movimiento
  monto       emparejados, pero con distinto monto o sentido              línea − movimiento
  otra_fecha  lo tienes, fechado fuera del periodo                        +línea
  lectura     el resumen del banco no suma lo que suman las líneas leídas  cambio del banco − Σ líneas

Convención de signo (la misma del libro): positivo = el saldo sube; en una tarjeta, una compra es negativa.
"""
from __future__ import annotations

from datetime import date, datetime, time

from app import cuadre_extracto as cx
from app.contabilidad import FUENTE_APORTE_META, delta_saldo

TOL = cx.TOLERANCIA
MAX_ITEMS = 60
NO_EDITABLES = (FUENTE_APORTE_META, "transferencia_interna")
DIAS_MISMA_COMPRA = 3
# Conceptos que algunos extractos traen solo en el resumen (no como línea): si se registraron como movimiento, cuentan como línea.
_DEL_RESUMEN = (("rendimientos", "rendimiento", 1, "Rendimientos (resumen del extracto)"),
                ("impuesto_4x1000", "impuesto_4x1000", -1, "Impuesto 4x1000 (resumen del extracto)"),
                ("costos_retiro", "costos_retiro", -1, "Costos por retiro (resumen del extracto)"))
_NO_ES_LINEA = ("sobrante", "sobrante_resuelto")


def _lineas(review: list[dict], lectura: dict | None, fin: date) -> list[dict]:
    out = []
    for i in review or []:
        if i.get("estado") in _NO_ES_LINEA or i.get("tipo") not in ("income", "expense"):
            continue
        monto = float(i.get("monto") or 0)
        out.append({"valor": monto if i["tipo"] == "income" else -monto, "fecha": cx.a_fecha(i.get("fecha")),
                    "descripcion": (i.get("descripcion") or "")[:60], "estado": i.get("estado"), "fingerprint": i.get("fingerprint"),
                    "ids": [x for x in (i.get("match_id"), i.get("movimiento_id")) if x]})
    ajustes = (lectura or {}).get("ajustes_extracto") or {}
    for clave, marca, signo, nombre in _DEL_RESUMEN:
        monto = (ajustes.get(clave) or {}).get("monto")
        if monto and not any(i.get(marca) for i in review or []):
            out.append({"valor": signo * float(monto), "fecha": fin, "descripcion": nombre, "estado": "resumen",
                        "fingerprint": None, "ids": []})
    return out


def _item(tipo: str, efecto: float, texto: str, **extra) -> dict:
    return {"tipo": tipo, "efecto": round(efecto, 2), "texto": texto, **extra}


def _iso(f) -> str | None:
    return f.date().isoformat() if isinstance(f, datetime) else (f.isoformat() if f else None)


def desglosar(review: list[dict], lectura: dict | None, filas: list[dict], es_apertura, ini: date, fin: date,
              banco_cambio: float) -> list[dict]:
    """Lista de partidas que suman `banco_cambio − Σ(movimientos del periodo)`. Vacía si no hay nada que explicar."""
    d_ini, d_fin = datetime.combine(ini, time.min), datetime.combine(fin, time.max)
    por_id = {f["id"]: f for f in filas}
    ventana = {f["id"]: f for f in filas
               if f["fecha"] is not None and d_ini <= f["fecha"] <= d_fin and not es_apertura(f) and delta_saldo(f)}
    libres = dict(ventana)
    lineas = _lineas(review, lectura, fin)
    items: list[dict] = []

    # 1) Emparejar por el vínculo guardado al conciliar; 2) lo que quede, por mismo monto y fecha cercana.
    parejas: dict[int, dict] = {}
    fuera: dict[int, dict] = {}
    usados: set[str] = set()
    for n, linea in enumerate(lineas):
        for mid in linea["ids"]:
            if mid in libres:
                parejas[n] = libres.pop(mid)
                usados.add(mid)
                break
            if mid in por_id and mid not in ventana and mid not in usados and delta_saldo(por_id[mid]):
                fuera[n] = por_id[mid]
                usados.add(mid)
                break
    for n, linea in enumerate(lineas):
        if n in parejas or n in fuera:
            continue
        for mid, f in libres.items():
            cerca = linea["fecha"] is None or abs((f["fecha"].date() - linea["fecha"]).days) <= DIAS_MISMA_COMPRA
            if cerca and abs(delta_saldo(f) - linea["valor"]) < TOL:
                parejas[n] = libres.pop(mid)
                usados.add(mid)
                break

    # ¿Hay una línea que, sin ella, el propio extracto sí suma? Entonces se leyó de más (p. ej. un «Gracias por tu pago»
    # tomado como compra). Si aún tiene movimiento se señala; si ya se borró, simplemente no cuenta.
    hueco = banco_cambio - sum(l["valor"] for l in lineas)
    margen = max(TOL, 100.0)  # redondeos del banco
    leida_de_mas = None
    if abs(hueco) >= TOL:
        candidatas = [(abs(hueco + l["valor"]), n) for n, l in enumerate(lineas)
                      if abs(l["valor"]) > margen and abs(hueco + l["valor"]) <= margen]
        if candidatas:
            leida_de_mas = min(candidatas, key=lambda c: (c[0], c[1] in parejas))[1]  # entre iguales, la que ya no tiene movimiento
            hueco += lineas[leida_de_mas]["valor"]

    for n, linea in enumerate(lineas):
        comun = {"fecha": _iso(linea["fecha"]), "descripcion": linea["descripcion"], "monto_banco": round(linea["valor"], 2)}
        if n == leida_de_mas:
            if n in parejas:
                items.append(_item("de_mas", -delta_saldo(parejas[n]), "Parece leída de más: sin esta línea tu extracto sí suma",
                                   movimiento_id=parejas[n]["id"], **comun))
            continue  # sin movimiento: ya se borró, no hay nada que explicar
        if n in parejas:
            f = parejas[n]
            mio = delta_saldo(f)
            if abs(linea["valor"] - mio) >= TOL:
                items.append(_item("monto", linea["valor"] - mio, "El banco dice otro valor que el tuyo",
                                   movimiento_id=f["id"], monto_app=round(mio, 2), **comun))
        elif n in fuera:
            f = fuera[n]
            items.append(_item("otra_fecha", linea["valor"], "Lo tienes, pero con una fecha fuera de este periodo",
                               movimiento_id=f["id"], fecha_app=_iso(f["fecha"]), monto_app=round(delta_saldo(f), 2), **comun))
        elif abs(linea["valor"]) >= TOL:
            borrado = linea["estado"] == "borrado_antes"
            items.append(_item("falta", linea["valor"],
                               "Está en tu extracto y lo borraste de la app" if borrado else "Está en tu extracto y no en tu app",
                               fingerprint=linea["fingerprint"], estado_linea=linea["estado"], **comun))

    for f in libres.values():
        v = delta_saldo(f)
        items.append(_item("sobra", -v, "Está en tu app y tu extracto no lo trae", movimiento_id=f["id"], fecha=_iso(f["fecha"]),
                           descripcion=(f.get("descripcion") or "")[:60], monto_app=round(v, 2),
                           movible=v < 0 and f.get("fuente") not in NO_EDITABLES))

    if abs(hueco) >= TOL:
        items.append(_item("lectura", hueco,
                           "El resumen del banco no suma lo mismo que las líneas que pude leer: hay algo que no aparece como línea",
                           fecha=None, descripcion="Diferencia del propio extracto"))
    items.sort(key=lambda x: -abs(x["efecto"]))
    if len(items) > MAX_ITEMS:  # no se pierde plata: lo que no se lista se suma en una sola partida
        resto = items[MAX_ITEMS - 1:]
        items = items[:MAX_ITEMS - 1] + [_item("otros", sum(x["efecto"] for x in resto), f"Otras {len(resto)} partidas más pequeñas",
                                               fecha=None, descripcion="Resumen")]
    return items
