import { useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { api } from '../lib/api'
import { formatCOP } from '../lib/format'
import { diaCorto } from '../lib/fechaMovimiento'
import { mensajeError } from '../lib/cuadreExtracto'
import { firmado } from '../lib/cuadreEncadenado'
import { leerMonto } from '../lib/cuentaNueva'

// «De dónde sale la diferencia»: cada partida que manda el servidor (suman EXACTO la diferencia del mes) con lo que se
// puede hacer desde aquí. Nunca cambia nada sin que la persona confirme.
const VER = { sobra: 'Revisar este movimiento', monto: 'Revisar este movimiento', otra_fecha: 'Corregir la fecha', de_mas: 'Revisar y borrar' }

function Enlace({ to, children }) {
  const clase = 'min-h-11 inline-flex items-center font-semibold text-accent hover:underline underline-offset-4'
  return useInRouterContext() ? <Link to={to} className={clase}>{children}</Link> : <a href={`#${to}`} className={clase}>{children}</a>
}

// Importar UNA línea del extracto que falta: pide confirmación y se puede borrar luego desde Movimientos.
function Agregar({ historialId, item, moneda, onHecho }) {
  const [pidiendo, setPidiendo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  async function agregar() {
    setOcupado(true)
    setError('')
    try {
      await api.importarFaltantes(historialId, [item.fingerprint], {}, null)
      onHecho?.()
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setOcupado(false)
    }
  }
  return (
    <>
      {!pidiendo ? (
        <button type="button" onClick={() => setPidiendo(true)} className="min-h-11 font-semibold text-accent hover:underline underline-offset-4">
          Agregar a mi app
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 py-1">
          <span>Se agrega y tu saldo cambia {firmado(item.efecto, moneda)}.</span>
          <button type="button" disabled={ocupado} onClick={agregar} className="btn btn-primario btn-sm">{ocupado ? 'Un momento…' : 'Sí, agregarlo'}</button>
          <button type="button" disabled={ocupado} onClick={() => setPidiendo(false)} className="btn btn-secundario btn-sm">Cancelar</button>
        </div>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </>
  )
}

// El saldo que se leyó del extracto está mal: se escribe el correcto (queda marcado como escrito a mano y no se pisa).
export function CorregirSaldo({ historialId, fechaCorte, tarjeta, moneda, onHecho }) {
  const [abierto, setAbierto] = useState(false)
  const [saldo, setSaldo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  async function guardar(e) {
    e.preventDefault()
    // leerMonto entiende «120.406,37» y también «120406.37» (sin confundir el punto decimal con el de miles)
    const limpio = saldo.trim()
    if (!/^-?[$\s]*[\d.,]+$/.test(limpio)) return setError('Escribe solo números, como aparece en tu extracto.')
    const n = limpio.startsWith('-') ? -leerMonto(limpio) : leerMonto(limpio)
    setOcupado(true)
    setError('')
    try {
      // En una tarjeta se escribe lo que se DEBÍA (positivo) y se guarda en negativo.
      await api.cuadreSaldos({ historial_id: historialId, saldo_final: tarjeta ? -Math.abs(n) : n, fecha_corte: fechaCorte, confirmar: true })
      setAbierto(false)
      onHecho?.()
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setOcupado(false)
    }
  }
  if (!historialId || !fechaCorte) return null
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="min-h-11 text-left font-semibold text-accent hover:underline underline-offset-4">
        El saldo que se leyó está mal: corregirlo
      </button>
    )
  }
  return (
    <form onSubmit={guardar} className="mt-1 rounded-xl bg-paper-raised border border-line p-3">
      <label className="flex flex-col gap-1 text-ink-soft">
        {tarjeta ? `Cuánto debías al corte, según tu extracto (${moneda})` : `Saldo al corte según tu extracto (${moneda})`}
        <input inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} placeholder="Ej. 120.406,37" className="campo-entrada" />
      </label>
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={ocupado} className="btn btn-primario btn-sm">{ocupado ? 'Guardando…' : 'Guardar saldo'}</button>
        <button type="button" disabled={ocupado} onClick={() => setAbierto(false)} className="btn btn-secundario btn-sm">Cancelar</button>
      </div>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </form>
  )
}

export default function DesgloseDiferencia({ items = [], diferencia, despuesDelCorte, historialId, fechaCorte, tarjeta = false, moneda = 'COP', onHecho }) {
  if (!items.length && !despuesDelCorte) return null
  return (
    <div className="mt-2 text-xs" data-testid="desglose">
      {items.length > 0 && (
        <>
          <p className="font-semibold">De dónde sale la diferencia{diferencia != null ? ` de ${formatCOP(Math.abs(diferencia), moneda)}` : ''}</p>
          <ul className="mt-1 divide-y divide-line rounded-xl bg-paper-raised border border-line">
            {items.map((x, i) => (
              <li key={`${x.tipo}-${x.movimiento_id || x.fingerprint || i}`} className="px-3 py-2" data-tipo={x.tipo}>
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words font-medium">
                    {x.fecha ? `${diaCorto(x.fecha) || x.fecha} · ` : ''}{x.descripcion}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{firmado(x.efecto, moneda)}</span>
                </div>
                <p className="text-ink-soft">
                  {x.texto}
                  {x.tipo === 'monto' ? ` (tú: ${formatCOP(Math.abs(x.monto_app), moneda)}, banco: ${formatCOP(Math.abs(x.monto_banco), moneda)})` : ''}
                </p>
                {VER[x.tipo] && x.movimiento_id && <Enlace to={`/movimientos/${x.movimiento_id}`}>{VER[x.tipo]}</Enlace>}
                {x.tipo === 'falta' && x.fingerprint && x.estado_linea !== 'borrado_antes' && historialId && (
                  <Agregar historialId={historialId} item={x} moneda={moneda} onHecho={onHecho} />
                )}
                {x.tipo === 'lectura' && (
                  <CorregirSaldo historialId={historialId} fechaCorte={fechaCorte} tarjeta={tarjeta} moneda={moneda} onHecho={onHecho} />
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-ink-soft">Estas partidas suman exactamente la diferencia. «+» es plata que el banco tiene a favor y tú no; «−» al revés.</p>
        </>
      )}
      {despuesDelCorte ? (
        <p className="mt-1 text-ink-soft" data-testid="despues-del-corte">
          Tu extracto muestra además {formatCOP(despuesDelCorte, moneda)} de cupo usado después del corte. Eso es del mes siguiente y no entra aquí.
        </p>
      ) : null}
    </div>
  )
}
