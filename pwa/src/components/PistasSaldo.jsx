import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useBloqueo } from '../lib/BloqueoContext'
import { textoError } from '../lib/textoError'
import { diaCorto } from '../lib/fechaMovimiento'

const REDONDEO = 100 // igual que el servidor (app/pistas_saldo.py)

// Antes de «Ajustar saldo»: qué podría explicar la diferencia con el banco. Un ajuste la tapa; esto la resuelve.
export default function PistasSaldo({ cuenta, saldoReal, diferencia, credito, onHecho }) {
  const { fmt } = useBloqueo()
  const [pistas, setPistas] = useState([])
  const [pidiendo, setPidiendo] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const grande = Math.abs(diferencia) >= REDONDEO

  useEffect(() => {
    setPistas([])
    setPidiendo(null)
    if (!grande) return undefined
    let vigente = true
    // Se espera a que termine de escribir para no preguntar por cada dígito.
    const t = setTimeout(() => {
      Promise.resolve().then(() => api.pistasSaldo(cuenta.id, saldoReal))
        .then((r) => vigente && setPistas(r?.pistas || []))
        .catch(() => {}) // es una ayuda: si falla, el ajuste sigue igual
    }, 500)
    return () => { vigente = false; clearTimeout(t) }
  }, [cuenta.id, saldoReal, grande])

  async function traer(p) {
    setOcupado(true)
    setError('')
    try {
      await api.editarMovimiento(p.movimiento_id, { cuenta_id: cuenta.id })
      await onHecho()
    } catch (err) {
      setError(textoError(err, 'pasar el movimiento'))
    } finally {
      setOcupado(false)
    }
  }

  if (Math.abs(diferencia) < 0.005) return null
  const cuanto = fmt(Math.abs(diferencia), cuenta.moneda)
  if (!grande) {
    return <p className="text-xs mt-2 text-ink-soft" data-testid="pistas-redondeo">Son {cuanto}: es redondeo, puedes confirmar el ajuste tranquilo.</p>
  }
  const frase = credito
    ? `Tu banco dice que debes ${cuanto} ${diferencia < 0 ? 'más' : 'menos'} que la app.`
    : `En tu banco hay ${cuanto} ${diferencia < 0 ? 'menos' : 'más'} que en la app.`
  const registrar = credito && diferencia > 0
    ? { tipo: 'transfer', texto: 'Registrar un pago a la tarjeta' }
    : diferencia < 0 ? { tipo: 'expense', texto: 'Registrar el gasto que falta' } : { tipo: 'income', texto: 'Registrar el ingreso que falta' }

  return (
    <div className="mt-3 rounded-xl border border-line bg-paper p-3 text-xs" data-testid="pistas-saldo">
      <p className="font-semibold">{frase}</p>
      <p className="text-ink-soft mt-0.5">Antes de ajustar, mira qué falta: un ajuste solo tapa la diferencia.</p>
      {pistas.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {pistas.map((p) => (
            <li key={p.movimiento_id} className="py-2">
              <p className="font-medium break-words">{diaCorto(p.fecha) || p.fecha} · {p.descripcion} · {fmt(p.monto, cuenta.moneda)}</p>
              {p.tipo === 'otra_cuenta' ? (
                <>
                  <p className="text-ink-soft">Está en «{p.cuenta}». Si fue con esta cuenta, la diferencia se resuelve.</p>
                  {pidiendo !== p.movimiento_id ? (
                    <button type="button" onClick={() => setPidiendo(p.movimiento_id)} className="min-h-11 font-semibold text-accent">Fue con esta cuenta</button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 py-1">
                      <span>Sale de «{p.cuenta}» y pasa a «{cuenta.nombre}».</span>
                      <button type="button" disabled={ocupado} onClick={() => traer(p)} className="btn btn-primario btn-sm">{ocupado ? 'Un momento…' : 'Sí, pasarlo'}</button>
                      <button type="button" disabled={ocupado} onClick={() => setPidiendo(null)} className="btn btn-secundario btn-sm">Cancelar</button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p className="text-ink-soft">Sin este movimiento la cifra coincide. ¿Está repetido o no pasó?</p>
                  <Link to={`/movimientos/${p.movimiento_id}`} className="min-h-11 inline-flex items-center font-semibold text-accent">Revisar este movimiento</Link>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Link to={`/agregar?tipo=${registrar.tipo}&cuenta=${cuenta.id}`} className="min-h-11 inline-flex items-center font-semibold text-accent">{registrar.texto}</Link>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  )
}
