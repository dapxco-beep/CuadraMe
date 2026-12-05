"""Pistas para cuadrar con el saldo del banco: movimientos tuyos que explicarían la diferencia. Solo lectura.

diferencia = saldo del banco − saldo de la app (en una tarjeta el saldo es negativo cuando debes).
  otra_cuenta  está registrado en otra cuenta y, traído aquí, la diferencia desaparece
  sobra        está en esta cuenta y, sin él, la diferencia desaparece
"""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from app.compartidos import cuentas_ids_accesibles, puede_editar_cuenta
from app.contabilidad import FUENTE_AJUSTE, FUENTE_APORTE_META, delta_saldo
from app.models import Cuenta, Movimiento
from app.utiles import ahora_co

REDONDEO = 100.0  # hasta aquí es redondeo del banco, no un movimiento que falta
DIAS = 90
MAX_PISTAS = 5
_NO_EDITABLES = (FUENTE_AJUSTE, FUENTE_APORTE_META, "transferencia_interna")


def buscar(db: Session, usuario_id: str, cuenta: Cuenta, saldo_real: float) -> dict:
    dif = round(saldo_real - (cuenta.saldo or 0.0), 2)
    redondeo = abs(dif) < REDONDEO
    out = {"diferencia": dif, "redondeo": redondeo, "pistas": []}
    if redondeo:
        return out
    ids = cuentas_ids_accesibles(db, usuario_id)
    cuentas = {c.id: c for c in db.query(Cuenta).filter(Cuenta.id.in_(ids)).all() if puede_editar_cuenta(db, usuario_id, c)}
    movs = (db.query(Movimiento)
            .filter(Movimiento.cuenta_id.in_(list(cuentas)), Movimiento.fecha >= ahora_co() - timedelta(days=DIAS))
            .order_by(Movimiento.fecha.desc()).all())
    halladas = []
    for m in movs:
        if m.fuente in _NO_EDITABLES:
            continue
        propia = m.cuenta_id == cuenta.id
        if not propia and cuentas[m.cuenta_id].moneda != cuenta.moneda:
            continue
        # En esta cuenta sobra si quitarlo cierra la diferencia; en otra, si traerlo la cierra.
        resto = abs((-delta_saldo(m) if propia else delta_saldo(m)) - dif)
        if resto < REDONDEO:
            halladas.append((resto, 0 if not propia else 1, {
                "tipo": "sobra" if propia else "otra_cuenta", "movimiento_id": m.id, "fecha": m.fecha.date().isoformat(),
                "descripcion": (m.titulo or m.descripcion or "")[:60], "monto": m.monto,
                "cuenta": cuentas[m.cuenta_id].nombre, "queda": round(resto, 2),
            }))
    halladas.sort(key=lambda h: (h[0], h[1]))  # primero el que cierra más exacto (los empates quedan del más reciente al más viejo)
    out["pistas"] = [h[2] for h in halladas[:MAX_PISTAS]]
    return out
