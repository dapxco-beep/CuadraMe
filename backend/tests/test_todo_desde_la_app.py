"""Lo que antes había que arreglar por detrás: pasar compras al periodo siguiente, pistas al comparar con el banco
y el aviso de tarjeta en el sentido correcto. Datos inventados."""
import os
import tempfile
from datetime import timedelta

os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'todo_app.db')}")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.auth import UsuarioActual, get_current_user  # noqa: E402
from app.main import app  # noqa: E402
from app.utiles import ahora_co  # noqa: E402

client = TestClient(app)
USUARIO = {"u": UsuarioActual(id="ta-0", email="t@test.com", nombre="Ta")}


@pytest.fixture(autouse=True)
def _ambiente():
    app.dependency_overrides[get_current_user] = lambda: USUARIO["u"]
    yield


def como(uid):
    USUARIO["u"] = UsuarioActual(id=uid, email=f"{uid}@test.com", nombre=uid)


def _cuenta(nombre, tipo="ahorro", saldo=0):
    r = client.post("/cuentas", json={"nombre": nombre, "tipo": tipo, "saldo": saldo, "moneda": "COP"})
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


def _mov(cuenta, monto, dias=3, tipo="expense", desc="x"):
    fecha = (ahora_co() - timedelta(days=dias)).replace(microsecond=0).isoformat()
    r = client.post("/movimientos", json={"cuenta_id": cuenta, "tipo": tipo, "monto": monto, "descripcion": desc,
                                          "categoria": "Otros", "fecha": fecha, "confirmar_nuevo": True})
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


def _ver(mid):
    return client.get(f"/movimientos/{mid}").json()


def _saldo(cid):
    return next(c["saldo"] for c in client.get("/cuentas").json() if c["id"] == cid)


def test_pasar_al_periodo_siguiente_mueve_todos_conserva_el_saldo_y_se_puede_deshacer():
    como("ta-1")
    cta = _cuenta("Tarjeta", "credito")
    a, b = _mov(cta, 40000, dias=10), _mov(cta, 7000, dias=9)
    corte = (ahora_co() - timedelta(days=5)).date()
    antes = _saldo(cta)
    r = client.post("/movimientos/pasar-al-periodo-siguiente", json={"movimiento_ids": [a, b], "fecha_corte": corte.isoformat()})
    assert r.status_code == 200, r.text
    dia = (corte + timedelta(days=1)).isoformat()
    for mid in (a, b):
        assert _ver(mid)["fecha"].startswith(dia)
        assert "no salió en el extracto" in _ver(mid)["notas"]
    assert _saldo(cta) == antes
    previo = r.json()["antes"][0]
    assert client.put(f"/movimientos/{previo['id']}", json={"fecha": previo["fecha"], "notas": previo["notas"]}).status_code == 200
    assert _ver(previo["id"])["fecha"] == previo["fecha"] and not _ver(previo["id"])["notas"]


def test_si_uno_no_se_puede_no_se_mueve_ninguno_y_nadie_toca_lo_ajeno():
    como("ta-2")
    cta = _cuenta("Ahorros")
    viejo, despues = _mov(cta, 1000, dias=10), _mov(cta, 2000, dias=1)
    corte = (ahora_co() - timedelta(days=5)).date().isoformat()
    fecha = _ver(viejo)["fecha"]
    r = client.post("/movimientos/pasar-al-periodo-siguiente", json={"movimiento_ids": [viejo, despues], "fecha_corte": corte})
    assert r.status_code == 400
    assert _ver(viejo)["fecha"] == fecha
    como("ta-otro")
    r = client.post("/movimientos/pasar-al-periodo-siguiente", json={"movimiento_ids": [viejo], "fecha_corte": corte})
    assert r.status_code == 404


def test_pistas_encuentra_lo_que_esta_en_otra_cuenta_y_lo_que_sobra():
    como("ta-3")
    tarjeta, ahorros = _cuenta("Tarjeta", "credito"), _cuenta("Ahorros", saldo=500000)
    otro = _mov(ahorros, 40723, desc="Gasolinera")
    r = client.get(f"/cuentas/{tarjeta}/pistas-saldo", params={"saldo_real": _saldo(tarjeta) - 40767.85}).json()
    assert [(p["tipo"], p["movimiento_id"], p["cuenta"]) for p in r["pistas"]] == [("otra_cuenta", otro, "Ahorros")]
    assert r["diferencia"] == -40767.85
    repetido = _mov(tarjeta, 9000, desc="Dos veces")
    r = client.get(f"/cuentas/{tarjeta}/pistas-saldo", params={"saldo_real": _saldo(tarjeta) + 9000}).json()
    assert ("sobra", repetido) in [(p["tipo"], p["movimiento_id"]) for p in r["pistas"]]


def test_pistas_trata_lo_pequeno_como_redondeo_y_no_muestra_cuentas_ajenas():
    como("ta-4")
    cta = _cuenta("Ahorros", saldo=100000)
    r = client.get(f"/cuentas/{cta}/pistas-saldo", params={"saldo_real": 100045}).json()
    assert r["redondeo"] is True and r["pistas"] == []
    como("ta-intruso")
    assert client.get(f"/cuentas/{cta}/pistas-saldo", params={"saldo_real": 0}).status_code == 404


def test_el_aviso_de_tarjeta_dice_quien_tiene_mas_deuda():
    from app import cuadre_encadenado as ce

    class Cuenta:
        tipo = "credito"

    def fila(dif):
        return {"estado": "cuadra", "diferencia": dif, "arrastre": 0, "etiqueta": "Noviembre 2026", "causas": [],
                "desglose": [{}, {}], "cadena_rota": False, "acumulada": dif, "mes": "2026-11"}

    f = fila(706366.0)  # el banco tiene más saldo (menos deuda) que la app
    ce._clasificar([f], Cuenta(), "COP")
    assert "tu app muestra $706.366 más de deuda que tu banco" in f["texto"]
    f = fila(-5000.0)
    ce._clasificar([f], Cuenta(), "COP")
    assert "tu app muestra $5.000 menos de deuda que tu banco" in f["texto"]


def test_solo_las_compras_se_pueden_pasar_al_periodo_siguiente():
    from datetime import date, datetime

    from app import cuadre_desglose

    def mov(i, tipo, fuente="manual"):
        return {"id": i, "fecha": datetime(2026, 11, 5, 12), "monto": 500, "tipo": tipo, "descripcion": i, "fuente": fuente, "notas": ""}

    filas = [mov("compra", "expense"), mov("abono", "income"), mov("aporte", "expense", "aporte_meta")]
    items = cuadre_desglose.desglosar([], None, filas, lambda f: False, date(2026, 11, 1), date(2026, 11, 30), 0)
    assert {x["movimiento_id"]: x["movible"] for x in items if x["tipo"] == "sobra"} == {"compra": True, "abono": False, "aporte": False}
