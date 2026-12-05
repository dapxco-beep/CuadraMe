"""Cuadre explicado: saldo de tarjeta al corte, desglose que siempre suma, «faltan N» fantasma, pago mal leído y
recordatorios de pago. Datos inventados."""
from datetime import date, datetime

from app import cuadre_desglose, deuda_tarjeta as dt, estado_traer
from app.extractos_gmail import es_notificacion_transaccion, es_recordatorio_de_pago
from app.extractos_tarjeta_nu import _RE_GRACIAS, _RE_PAGO

# Resumen con compras DESPUÉS del corte: el cupo usado (900.000) no es la deuda al corte (120.000)
RESUMEN = {"deuda_a_pagar": 270000.0, "deuda_restante": 60000.0, "cuota_manejo": 12000.0, "cargos_conversion": 300.0,
           "intereses": 1700.0, "abonaste": 224000.0, "usado": 900000.0, "deuda_total_hasta": None}


def test_la_deuda_al_corte_sale_de_la_formula_y_no_del_cupo_usado():
    assert dt.usado_de_resumen(RESUMEN) == (120000.0, "extracto")
    assert dt.usado_despues_del_corte(RESUMEN) == 780000.0


def test_la_cifra_literal_del_extracto_manda():
    assert dt.usado_de_resumen({**RESUMEN, "deuda_total_hasta": 119000.0})[0] == 119000.0


def test_sin_abonaste_no_se_usa_la_formula_y_queda_el_usado():
    r = {**RESUMEN, "abonaste": None, "usado": 50000.0}
    assert dt.usado_de_resumen(r) == (50000.0, "extracto")
    assert dt.usado_despues_del_corte(r) == 0.0


def test_un_sobrante_ya_resuelto_no_cuenta_como_falta_registrar():
    review = [{"estado": "importado"}, {"estado": "completado"}, {"estado": "sobrante_resuelto"},
              {"estado": "sobrante_resuelto"}, {"estado": "sobrante"}]
    c = estado_traer.contar_review(review)
    assert (c["leidas"], c["por_revisar"]) == (2, 0)
    assert estado_traer.estado_de_conteo(c) == estado_traer.AL_DIA


def _mov(i, dia, monto, tipo="expense", desc="x"):
    return {"id": i, "fecha": datetime(2026, 11, dia, 12), "monto": monto, "tipo": tipo, "descripcion": desc,
            "fuente": "manual", "notas": ""}


def _linea(monto, tipo="expense", dia=5, estado="exacto", match=None, desc="y"):
    return {"monto": monto, "tipo": tipo, "fecha": f"2026-11-{dia:02d}", "estado": estado, "match_id": match,
            "descripcion": desc, "fingerprint": f"fp-{monto}-{dia}"}


def _desglose(review, movs, banco_cambio, lectura=None):
    return cuadre_desglose.desglosar(review, lectura, movs, lambda f: False, date(2026, 11, 1), date(2026, 11, 30), banco_cambio)


def _app(movs):
    return sum(m["monto"] if m["tipo"] == "income" else -m["monto"] for m in movs if m["fecha"].month == 11)


def test_cada_tipo_de_partida_y_la_suma_es_exactamente_la_diferencia():
    movs = [_mov("a", 3, 1000), _mov("b", 4, 5100), _mov("c", 8, 700, desc="solo mío"),
            {**_mov("d", 1, 900), "fecha": datetime(2026, 12, 2, 12)}]
    review = [_linea(1000, match="a", dia=3), _linea(5000, match="b", dia=4), _linea(900, match="d", dia=29),
              _linea(2500, dia=10, estado="faltante")]
    banco = -(1000 + 5000 + 900 + 2500) - 40  # 40 que el banco cobra sin línea
    items = _desglose(review, movs, banco)
    por_tipo = {x["tipo"]: x["efecto"] for x in items}
    assert por_tipo == {"monto": 100, "otra_fecha": -900, "falta": -2500, "sobra": 700, "lectura": -40}
    assert round(sum(x["efecto"] for x in items), 2) == round(banco - _app(movs), 2)


def test_una_linea_leida_de_mas_se_senala_con_su_movimiento():
    movs = [_mov("p", 5, 300000, "income"), _mov("malo", 5, 300000, "expense", "Gracias por tu"), _mov("g", 6, 40000)]
    review = [_linea(300000, "income", match="p"), _linea(300000, "expense", match="malo", desc="Gracias por tu"),
              _linea(40000, dia=6, match="g")]
    banco = 300000 - 40000 - 45  # el resumen no incluye el gasto inventado
    items = _desglose(review, movs, banco)
    de_mas = next(x for x in items if x["tipo"] == "de_mas")
    assert (de_mas["movimiento_id"], de_mas["efecto"]) == ("malo", 300000)
    assert [x["efecto"] for x in items if x["tipo"] == "lectura"] == [-45]
    assert round(sum(x["efecto"] for x in items), 2) == round(banco - _app(movs), 2)


def test_todo_emparejado_no_deja_partidas():
    movs = [_mov("a", 3, 1000)]
    assert _desglose([_linea(1000, match="a", dia=3)], movs, -1000) == []


def test_sin_vinculo_guardado_empareja_por_monto_y_fecha_cercana():
    movs = [_mov("a", 5, 1000)]
    assert _desglose([_linea(1000, dia=4, estado="importado")], movs, -1000) == []


def test_los_conceptos_del_resumen_registrados_no_salen_como_sobrantes():
    movs = [_mov("r", 30, 500, "income", "Rendimientos")]
    assert _desglose([], movs, 500, {"ajustes_extracto": {"rendimientos": {"monto": 500}}}) == []


def test_muchas_partidas_se_recortan_sin_perder_plata():
    movs = [_mov(str(n), 1 + n % 28, 10 + n) for n in range(90)]
    items = _desglose([], movs, 0)
    assert len(items) == cuadre_desglose.MAX_ITEMS
    assert round(sum(x["efecto"] for x in items), 2) == round(-_app(movs), 2)


def test_gracias_por_tu_partido_sigue_siendo_un_pago():
    for t in ("Gracias por tu pago", "Gracias por tu", "Pago de tu tarjeta"):
        assert _RE_PAGO.match(t), t
    assert _RE_GRACIAS.match("Gracias por tu")
    for t in ("Gracias por tu compra", "Gracias Market", "Pagoda Restaurante"):
        assert not _RE_PAGO.match(t), t


def test_un_recordatorio_de_fecha_limite_no_es_una_transaccion():
    asunto = "No dejes que se acabe el día sin pagar tu tarjeta."
    texto = "Entra a la app para hacer tu pago. Hoy es tu fecha límite de pago. Queremos recordarte que..."
    assert es_recordatorio_de_pago(asunto, texto)
    assert es_notificacion_transaccion(asunto, texto) is False
    for otro in ("Tu factura vence mañana", "Recuerda pagar tu tarjeta", "Tu pago está por vencer"):
        assert es_recordatorio_de_pago(otro), otro


def test_las_confirmaciones_y_compras_siguen_siendo_transacciones():
    for asunto, texto in (("Recibimos tu pago", "Tu pago de $50.000 a la tarjeta fue exitoso"),
                          ("Compra aprobada", "Pagaste $20.000 en la tienda"),
                          ("Transferencia enviada", "Enviaste $10.000")):
        assert not es_recordatorio_de_pago(asunto, texto), asunto


def test_recordatorios_por_notificacion_del_celular_no_crean_movimientos():
    from app import notificaciones as n

    for texto in ("No dejes que se acabe el día sin pagar tu tarjeta. Debes $120.000",
                  "Tu factura vence mañana por $80.000. Si ya pagaste, ignora este mensaje.",
                  "Hoy es tu fecha límite de pago: $120.000"):
        assert n.interpretar("com.nu.production", "Nu", texto) is None, texto


def test_una_compra_real_que_menciona_vencimiento_sigue_registrandose():
    from app import notificaciones as n

    r = n.interpretar("com.nu.production", "Nu", "Compraste $20.000 en Tienda Ara")
    assert r is not None and r.monto == 20000
    assert not es_recordatorio_de_pago("Compra aprobada", "Compraste $20.000. Tu factura vence el 4")
    assert es_recordatorio_de_pago("Tu pago vence hoy", "Si ya pagaste, ignora este mensaje.")


def test_una_linea_leida_de_mas_ya_borrada_desaparece_del_desglose():
    movs = [_mov("p", 5, 300000, "income"), _mov("g", 6, 40000), _mov("s", 23, 33000, "income")]
    review = [_linea(300000, "income", match="p"), _linea(300000, "expense", estado="importado", desc="Gracias por tu"),
              _linea(40000, dia=6, match="g")]
    banco = 300000 - 40000 - 45
    items = _desglose(review, movs, banco)
    assert sorted(x["tipo"] for x in items) == ["lectura", "sobra"]  # ni «falta» ni «de_mas» por el gasto ya borrado
    assert round(sum(x["efecto"] for x in items), 2) == round(banco - _app(movs), 2)
