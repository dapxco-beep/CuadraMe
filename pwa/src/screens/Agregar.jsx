import { fechaLocalISO, hoyISO } from '../lib/fechaLocal'
import { textoError } from '../lib/textoError'
import { error as hapticoError, exito } from '../lib/haptico'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useVolver } from '../lib/useVolver'
import { Calendar, Camera, Image as ImagenIcono, Info, Sparkles, Users, X } from 'lucide-react'
import Icono from '../components/Icono'
import { api } from '../lib/api'
import { useAuth } from '../lib/AuthContext'
import { encolarMovimiento } from '../lib/colaOffline'
import { prepararImagen } from '../lib/imagen'
import { formatCOP, formatMoneda } from '../lib/format'
import { useCuentas } from '../lib/CuentasContext'
import { compartirMovimientoEnParche } from '../lib/hogares'
import { cuentaInicial, guardarUltimaCuenta, leerUltimaCuenta } from '../lib/efectivo'
import { useDialogos } from '../lib/DialogosContext'
import SugerenciaIngreso from '../components/SugerenciaIngreso'
import { useCategorias } from '../lib/CategoriasContext'
import TarjetaCuenta from '../components/TarjetaCuenta'
import InputMonto from '../components/InputMonto'

function calcularFrecuentes(movimientos) {
  const vistos = new Map()
  for (const m of movimientos) {
    if (m.tipo === 'transfer') continue // las transferencias no son un gasto que se repita
    const clave = m.descripcion.trim().toLowerCase()
    if (!vistos.has(clave)) {
      vistos.set(clave, { descripcion: m.descripcion, categoria: m.categoria, tipo: m.tipo, monto: m.monto, veces: 0 })
    }
    vistos.get(clave).veces += 1
  }
  return [...vistos.values()].sort((a, b) => b.veces - a.veces).slice(0, 30)
}

// Solo los del tipo de la pestaña activa: en "Gasto" no salen ingresos (ni al revés).
export function frecuentesDelTipo(frecuentes, tipo) {
  return frecuentes.filter((f) => f.tipo === tipo).slice(0, 6)
}

// Guía paso a paso (se abre con /agregar?guia=1 desde Ayuda o Perfil): señala cada parte de esta pantalla. Se baja solo al usarla.
const PistasGuiadas = lazy(() => import('../components/PistasGuiadas'))
const CLAVE_PRACTICA_AGREGAR = 'cuadrame:practica:agregar'
const PASOS_GUIA = [
  { selector: '[data-pista="tipo"]', titulo: '¿Qué vas a anotar?', texto: 'Gasto si salió plata, Ingreso si entró, y Pasar plata para moverla entre tus cuentas. Toca el que sea.', espera: 'tocar', hecho: 'Perfecto' },
  { selector: '[data-pista="monto"]', titulo: 'Escribe cuánto fue', texto: 'Solo números, sin puntos ni comas. Por ejemplo 15000 para quince mil pesos.', espera: 'escribir', hecho: 'Muy bien, ese es el monto' },
  { selector: '[data-pista="descripcion"]', titulo: '¿En qué fue?', texto: 'Escribe el comercio o el motivo: «Uber», «Mercado». CuadraMe adivina la categoría por ti.', espera: 'escribir', hecho: 'Listo, ya sabemos en qué fue' },
  { selector: '[data-pista="cuenta"]', titulo: '¿De qué cuenta salió?', texto: 'Desliza y toca la tarjeta de la cuenta con la que pagaste, así su saldo queda al día.', espera: 'tocar', hecho: 'Cuenta elegida' },
  { selector: '[data-pista="guardar"]', titulo: 'Y listo: guárdalo', texto: 'Toca Guardar. Si te equivocas, puedes deshacerlo desde el aviso que aparece. ¿Solo practicabas? Toca Cancelar y no se guarda nada.' },
]

export default function Agregar() {
  const navigate = useNavigate()
  // Cerrar o guardar vuelve a donde estaba el usuario (o a Inicio si entró directo, p. ej. desde el atajo);
  // así "atrás" nunca reabre el formulario ya guardado.
  const volver = useVolver('/')
  const { cuentas, recargar: recargarCuentas } = useCuentas()
  const auth = useAuth()
  const { avisar } = useDialogos() || {}
  const { nombres: todasLasCategorias, nombresDe: nombresDeTipo } = useCategorias()
  const nombresDe = (t) => (nombresDeTipo ? nombresDeTipo(t) : todasLasCategorias)
  const [monto, setMonto] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [params0] = useSearchParams()
  // ?cuenta=ID deja la cuenta elegida; al pasar plata (pagar la tarjeta) esa cuenta es la que RECIBE
  const [cuentaElegidaId, setCuentaId] = useState(() => (params0.get('tipo') === 'transfer' ? '' : params0.get('cuenta') || ''))
  const [cuentaDestinoId, setCuentaDestinoId] = useState(() => (params0.get('tipo') === 'transfer' ? params0.get('cuenta') || '' : ''))
  const [guiaAbierta, setGuiaAbierta] = useState(() => params0.get('guia') === '1')
  // Acceso rápido de Inicio: /agregar?tipo=income abre directo en Ingreso (o transfer en Pasar plata)
  const [tipo, setTipo] = useState(() => (['income', 'transfer'].includes(params0.get('tipo')) ? params0.get('tipo') : 'expense'))
  const [sugerirIngreso, setSugerirIngreso] = useState(null) // { monto, cuentaId } tras registrar un ingreso
  const [categoria, setCategoria] = useState('')
  const [categoriaAutoDetectada, setCategoriaAutoDetectada] = useState(false)
  const [parches, setParches] = useState([]) // mis parches: «¿Es de un parche?» solo sale si tengo alguno
  const [parcheId, setParcheId] = useState('') // '' = no se comparte
  useEffect(() => {
    Promise.resolve(api.hogares?.()).then((x) => Array.isArray(x) && setParches(x)).catch(() => {})
  }, [])
  const [frecuentes, setFrecuentes] = useState([])
  const [fecha, setFecha] = useState(hoyISO())
  const [mostrarFecha, setMostrarFecha] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [posibleDuplicado, setPosibleDuplicado] = useState(null) // mensaje del servidor si ya lo tiene por otro canal
  const [dupInfo, setDupInfo] = useState(null) // el movimiento que ya existía (id, tipo, descripción, notas)
  const carruselRef = useRef(null)
  const montoRef = useRef(null)
  const [params] = useSearchParams()
  // "Registrar gasto" desde la pregunta de Inicio abre aquí con el cursor en el monto
  // (teclado numérico listo), para registrar en un par de toques.
  useEffect(() => {
    if (params.get('foco') === 'monto') montoRef.current?.focus()
  }, [params])
  const [escaneando, setEscaneando] = useState(false)
  const [factura, setFactura] = useState(null) // datos extra leídos de la foto (solo informativos)
  const [errorFactura, setErrorFactura] = useState('')

  // Si el usuario aún no eligió cuenta se usa la primera: se deriva al renderizar
  // en vez de copiarla a un estado con un efecto (evita un render extra).
  // (la última cuenta usada, si existe; así quien gasta en efectivo no la elige cada vez)
  // Si llega a pagar una cuenta (destino fijado por el enlace), el origen por defecto no puede ser ella misma ni otra tarjeta.
  const origenDePago = tipo === 'transfer' && params0.get('cuenta') ? cuentas.find((c) => c.id !== params0.get('cuenta') && c.tipo !== 'credito')?.id : ''
  const cuentaId = cuentaElegidaId || origenDePago || cuentaInicial(cuentas, leerUltimaCuenta(auth?.usuario?.id))
  const cuentaActual = cuentas.find((c) => c.id === cuentaId)
  const esTransferencia = tipo === 'transfer'
  // Gastos e ingresos tienen sus propias categorías (Comida… / Salario…); «ambos» sale en las dos.
  const categoriasRapidas = nombresDe(tipo)
  useEffect(() => {
    // Al pasar de gasto a ingreso (o al revés) una categoría que no corresponde se quita
    if (categoria && !esTransferencia && !nombresDe(tipo).includes(categoria)) setCategoria('')
  }, [tipo]) // eslint-disable-line react-hooks/exhaustive-deps
  const destinosPosibles = cuentas.filter((c) => c.id !== cuentaId)
  const destinoId = destinosPosibles.some((c) => c.id === cuentaDestinoId)
    ? cuentaDestinoId
    : destinosPosibles[0]?.id || ''

  function seleccionarCuenta(id) {
    setCuentaId(id)
    const idx = cuentas.findIndex((c) => c.id === id)
    const el = carruselRef.current
    if (el && idx >= 0) {
      const tarjeta = el.children[idx]
      tarjeta?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }

  useEffect(() => {
    api.movimientos(60).then((movs) => setFrecuentes(calcularFrecuentes(movs))).catch(() => {})
  }, [])

  async function onDescripcionBlur() {
    if (!descripcion.trim() || categoria) return
    try {
      const r = await api.clasificar({ descripcion })
      if (r.categoria !== 'Otros') {
        setCategoria(r.categoria)
        setCategoriaAutoDetectada(true)
      }
    } catch {}
  }

  function usarFrecuente(f) {
    setDescripcion(f.descripcion)
    setCategoria(f.categoria)
    setCategoriaAutoDetectada(false)
    setTipo(f.tipo)
    setMonto(String(Math.round(f.monto)))
  }

  // La foto solo RELLENA el formulario: el usuario revisa y toca "Guardar" él mismo.
  async function leerFactura(e) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir la misma foto
    if (!archivo) return
    setErrorFactura('')
    setFactura(null)
    setEscaneando(true)
    try {
      const { base64, mime } = await prepararImagen(archivo)
      const r = await api.escanearFactura(base64, mime)
      setTipo('expense')
      setMonto(String(Math.round(r.total)))
      if (r.comercio) setDescripcion(r.comercio)
      if (r.fecha) setFecha(r.fecha)
      if (r.categoria && r.categoria !== 'Otros') {
        setCategoria(r.categoria)
        setCategoriaAutoDetectada(true)
      }
      setFactura(r)
    } catch (err) {
      setErrorFactura(err.message || 'No pudimos leer la factura. Prueba con otra foto o escribe los datos tú.')
    } finally {
      setEscaneando(false)
    }
  }

  function dividirGasto() {
    setError('')
    if (!monto || Number(monto) <= 0) return setError('Primero escribe cuánto fue, arriba, para poder dividirlo.')
    navigate('/dividir', {
      state: { monto: Number(monto), descripcion: descripcion.trim(), categoria: categoria || undefined, cuentaId, fecha },
    })
  }

  // «Es el mismo»: no se duplica. Si escribió algo distinto, se ofrece como nota del que ya estaba.
  function esElMismo() {
    const escrito = descripcion.trim()
    const distinto = escrito && dupInfo?.id && escrito.toLowerCase() !== (dupInfo.descripcion || '').trim().toLowerCase()
    const yaEsta = distinto && (dupInfo.notas || '').toLowerCase().includes(escrito.toLowerCase())
    avisar?.(
      'Listo, ya estaba. No lo duplicamos.',
      'ok',
      distinto && !yaEsta ? {
        accion: {
          texto: `Guardar «${escrito.slice(0, 30)}» como nota`,
          onClick: async () => {
            try {
              await api.editarMovimiento(dupInfo.id, { notas: [dupInfo.notas, escrito].filter(Boolean).join(' · ').slice(0, 1000) })
              avisar?.('Listo, quedó como nota del movimiento que ya tenías.', 'ok')
            } catch (e) {
              avisar?.(e.message || 'No pudimos guardar la nota. Puedes agregarla desde el movimiento.')
            }
          },
        },
      } : {},
    )
    volver()
  }

  async function guardar(confirmarNuevo = false) {
    setError('')
    setPosibleDuplicado(null)
    setDupInfo(null)
    if (!cuentaId) return setError('Primero crea una cuenta en «Cuentas» para poder guardar movimientos.')
    if (!monto || Number(monto) <= 0) return setError('Escribe cuánto fue, solo números. Por ejemplo 25000.')
    if (!esTransferencia && !descripcion.trim()) return setError('Cuéntanos en qué fue, por ejemplo «Éxito» o «Uber».')
    if (esTransferencia && !destinoId) return setError('Elige a qué cuenta va la plata. Para pasar plata necesitas dos cuentas.')

    setGuardando(true)
    try {
      if (esTransferencia) {
        await api.crearTransferencia({
          cuenta_origen_id: cuentaId,
          cuenta_destino_id: destinoId,
          monto: Number(monto),
          fecha: fecha ? `${fecha}T12:00:00` : undefined,
        })
        await recargarCuentas()
        const destino = destinosPosibles.find((c) => c.id === destinoId)
        avisar?.(
          destino?.tipo === 'credito'
            ? `Listo: pagaste ${formatCOP(Number(monto))} a ${destino.nombre}. No cuenta como gasto nuevo.`
            : `Listo: pasaste ${formatCOP(Number(monto))} a ${destino?.nombre || 'la otra cuenta'}. No cuenta como gasto.`,
          'ok',
        )
        volver()
        return
      }
      const creado = await api.crearMovimiento({
        cuenta_id: cuentaId,
        descripcion: descripcion.trim(),
        monto: Number(monto),
        tipo,
        categoria: categoria || undefined,
        fecha: fecha ? `${fecha}T12:00:00` : undefined,
        ...(confirmarNuevo ? { confirmar_nuevo: true } : {}),
      })
      guardarUltimaCuenta(auth?.usuario?.id, cuentaId)
      await recargarCuentas()
      exito() // confirmación táctil corta (donde el celular la soporta)
      // Si eligió un parche, el gasto ya guardado se comparte ahí (sin crear otro movimiento). Si falla, el gasto igual quedó.
      let compartidoEn = ''
      let falloCompartir = ''
      if (parcheId && creado?.id) {
        try {
          const c = await compartirMovimientoEnParche(parcheId, { id: creado.id, descripcion: descripcion.trim(), monto: Number(monto), categoria })
          compartidoEn = c.parche
        } catch (e) {
          falloCompartir = e.message || 'No pudimos compartirlo.'
        }
      }
      avisar?.(
        falloCompartir
          ? `Guardado: ${descripcion.trim()}. No se compartió en el parche (${falloCompartir}); puedes hacerlo desde el movimiento.`
          : `Guardado${compartidoEn ? ` y compartido en ${compartidoEn}` : ''}: ${descripcion.trim()} · ${formatCOP(Number(monto))}`,
        'ok',
        creado?.id ? {
        accion: {
          texto: 'Deshacer',
          onClick: async () => {
            try {
              await api.eliminarMovimiento(creado.id)
              await recargarCuentas()
              avisar?.('Listo, lo quitamos. No quedó guardado.', 'ok')
            } catch (e) {
              avisar?.(e.message || 'No pudimos quitarlo. Búscalo en Movimientos y bórralo desde ahí.')
            }
          },
        },
      } : {})
      // Un ingreso abre la sugerencia de reparto (fijos, ahorro, gasto libre); el
      // usuario la acepta o la descarta, y de ahí vuelve al inicio.
      let sinSugerencia = false
      try { sinSugerencia = localStorage.getItem('cuadrame:sin-sugerencia-ingreso') === '1' } catch { /* sin almacenamiento */ }
      if (tipo === 'income' && !sinSugerencia) {
        setSugerirIngreso({ monto: Number(monto), cuentaId })
        return
      }
      volver()
    } catch (err) {
      // Sin señal: el movimiento nuevo se guarda en el celular y sale solo cuando vuelve la red.
      // (Transferencias y ediciones no: esas piden conexión para no pisar cambios.)
      if (err.sinConexion && !esTransferencia && auth?.usuario?.id) {
        const guardado = encolarMovimiento(auth.usuario.id, {
          cuenta_id: cuentaId,
          descripcion: descripcion.trim(),
          monto: Number(monto),
          tipo,
          categoria: categoria || undefined,
          fecha: fecha ? `${fecha}T12:00:00` : undefined,
          ...(confirmarNuevo ? { confirmar_nuevo: true } : {}),
        })
        if (guardado) {
          window.dispatchEvent(new CustomEvent('cuadrame:cola-cambio'))
          window.dispatchEvent(
            new CustomEvent('cuadrame:aviso', {
              detail: { mensaje: 'Sin conexión: guardamos tu movimiento en el celular y lo enviamos cuando vuelva la señal.', tipo: 'info' },
            })
          )
          volver()
          return
        }
      }
      // Ya lo tienes por otro canal (atajo, correo, extracto): se pregunta en vez de duplicarlo.
      if (err.status === 409 && err.detalle?.codigo === 'posible_duplicado') {
        setPosibleDuplicado(err.detalle.mensaje || err.message)
        setDupInfo({
          id: err.detalle.movimiento_id,
          tipo: err.detalle.tipo || tipo,
          descripcion: err.detalle.descripcion_existente || '',
          notas: err.detalle.notas_existentes || '',
        })
      } else if (err.sinConexion && esTransferencia) {
        // Los datos del formulario se quedan: solo se avisa y se puede reintentar.
        setError('Pasar plata necesita internet; inténtalo cuando tengas señal.')
      } else {
        setError(textoError(err, 'guardarlo'))
      }
      hapticoError()
    } finally {
      setGuardando(false)
    }
  }

  if (sugerirIngreso) {
    return (
      <SugerenciaIngreso
        monto={sugerirIngreso.monto}
        cuentaId={sugerirIngreso.cuentaId}
        onClose={volver}
        onAplicado={recargarCuentas}
      />
    )
  }

  return (
    <div className="flex-1 flex flex-col pb-6">
      <header className="px-5 pantalla-top pb-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Nuevo movimiento</h1>
        <button
          onClick={volver}
          className="w-11 h-11 rounded-full bg-paper-raised border border-line flex items-center justify-center"
          aria-label="Cerrar"
        >
          <X size={20} />
        </button>
      </header>

      <div className="px-5 flex gap-2 mt-2" data-pista="tipo">
        {[
          { id: 'expense', label: 'Gasto' },
          { id: 'income', label: 'Ingreso' },
          ...(cuentas.length > 1 ? [{ id: 'transfer', label: 'Pasar plata' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTipo(t.id)}
            aria-pressed={tipo === t.id}
            className={`flex-1 rounded-2xl py-2.5 min-h-[44px] text-sm font-semibold border ${
              tipo === t.id ? 'bg-accent-soft text-accent border-accent' : 'border-line text-ink-soft'
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          onClick={() => setMostrarFecha((v) => !v)}
          className={`shrink-0 w-11 rounded-2xl border flex items-center justify-center ${
            fecha !== hoyISO() ? 'bg-accent-soft border-accent text-accent' : 'border-line text-ink-soft'
          }`}
          aria-label="Cambiar fecha"
        >
          <Calendar size={16} />
        </button>
      </div>

      {esTransferencia && (
        <p className="px-5 mt-2 text-xs text-ink-soft">Pasa plata de una cuenta tuya a otra, o paga tu tarjeta de crédito. No cuenta como gasto.</p>
      )}

      {!esTransferencia && (
        <div className="px-5 mt-2 flex gap-2">
          <label
            className={`flex-1 rounded-2xl border border-line bg-paper-raised py-2.5 min-h-[44px] text-xs font-semibold flex items-center justify-center gap-1.5 ${
              escaneando ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
            }`}
          >
            <Camera size={16} /> Foto de factura
            <input type="file" accept="image/*" capture="environment" className="hidden" aria-label="Tomar foto de factura" onChange={leerFactura} />
          </label>
          <label
            className={`shrink-0 w-11 rounded-2xl border border-line bg-paper-raised flex items-center justify-center ${
              escaneando ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
            }`}
            title="Elegir de la galería"
          >
            <ImagenIcono size={16} />
            <input type="file" accept="image/*" className="hidden" aria-label="Elegir factura de la galería" onChange={leerFactura} />
          </label>
          {tipo === 'expense' && (
            <button
              onClick={dividirGasto}
              className="flex-1 rounded-2xl border border-line bg-paper-raised py-2.5 min-h-[44px] text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Users size={16} /> Dividir
            </button>
          )}
        </div>
      )}

      {escaneando && (
        <p role="status" className="px-5 mt-2 text-xs text-accent flex items-center gap-1.5">
          <Sparkles size={16} className="animate-pulse" /> Leyendo tu factura...
        </p>
      )}
      {errorFactura && (
        <p role="alert" className="px-5 mt-2 text-xs text-danger">
          {errorFactura}
        </p>
      )}
      {factura && (
        <div role="status" className="mx-5 mt-2 rounded-2xl bg-accent-soft border border-accent/40 px-4 py-2.5 text-xs text-accent">
          <p className="font-semibold">Revisa los datos antes de guardar</p>
          <p className="mt-0.5">
            Puede que algo esté mal leído.
            {factura.impuestos != null && ` IVA/impuestos: ${formatMoneda(factura.impuestos, factura.moneda)}.`}
            {factura.propina != null && ` Propina: ${formatMoneda(factura.propina, factura.moneda)}.`}
            {cuentaActual && factura.moneda !== (cuentaActual.moneda || 'COP') &&
              ` La factura está en ${factura.moneda} y tu cuenta en ${cuentaActual.moneda}: ajusta el monto.`}
          </p>
        </div>
      )}

      {mostrarFecha && (
        <div className="px-5 mt-2">
          <div className="flex gap-2 mb-2">
            {[['Hoy', 0], ['Ayer', 1]].map(([texto, atras]) => {
              const d = new Date()
              d.setDate(d.getDate() - atras)
              const iso = fechaLocalISO(d)
              return (
                <button key={texto} type="button" onClick={() => setFecha(iso)} aria-pressed={fecha === iso}
                  className={`min-h-11 px-4 rounded-2xl border text-sm font-medium ${fecha === iso ? 'bg-accent-soft border-accent text-accent' : 'border-line text-ink-soft'}`}>
                  {texto}
                </button>
              )
            })}
          </div>
          <input
            type="date"
            value={fecha}
            max={hoyISO()}
            aria-label="Fecha del movimiento"
            onChange={(e) => setFecha(e.target.value)}
            className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-2.5 text-sm outline-none focus:border-accent"
          />
        </div>
      )}

      <div className="flex flex-col items-center justify-center px-8 py-8">
        <div className="flex items-baseline gap-1" data-pista="monto">
          <span className="text-3xl font-semibold text-ink-soft">$</span>
          <InputMonto entero
            value={monto}
            onValor={setMonto}
            placeholder="0"
            ref={montoRef}
            aria-label="Monto"
            className="monto-grande bg-transparent outline-none text-6xl font-semibold text-center w-full tabular-nums placeholder:text-ink-soft/40"
          />
        </div>
        <p className="text-sm text-ink-soft mt-2">{cuentaActual?.moneda || 'COP'}</p>
      </div>

      {!esTransferencia && (
      <div className="px-5 mb-4">
        <input
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          onBlur={onDescripcionBlur}
          placeholder="¿En qué fue? (ej. Éxito, Uber, Netflix)"
          aria-label="¿En qué fue?"
          data-pista="descripcion"
          autoCapitalize="sentences"
          autoComplete="off"
          enterKeyHint="done"
          onKeyDown={(e) => { if (e.key === 'Enter' && !guardando) { e.preventDefault(); guardar() } }}
          className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm outline-none focus:border-accent"
        />
        {categoriaAutoDetectada && categoria && (
          <div className="flex items-center gap-1.5 mt-2 text-xs text-accent">
            <Sparkles size={16} />
            <span>Detectamos: {categoria}</span>
          </div>
        )}
      </div>
      )}

      {!esTransferencia && frecuentesDelTipo(frecuentes, tipo).length > 0 && !descripcion && (
        <div className="px-5 mb-4">
          <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">Frecuentes</p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pr-9 borde-fade-der">
            {frecuentesDelTipo(frecuentes, tipo).map((f) => (
              <button
                key={f.descripcion}
                onClick={() => usarFrecuente(f)}
                className="shrink-0 rounded-2xl border border-line bg-paper-raised px-3.5 py-2.5 text-left"
              >
                <p className="text-xs font-semibold max-w-[140px] leading-snug line-clamp-2 break-words">{f.descripcion}</p>
                <p className="text-[11px] text-ink-soft mt-0.5">{formatCOP(f.monto)}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {cuentas.length > 1 && (
        <div className="mb-4" data-pista="cuenta">
          <p className="px-5 text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">
            {esTransferencia ? 'Desde' : 'Cuenta'}
            {cuentaActual && <span className="normal-case tracking-normal"> · <b className="text-ink">{cuentaActual.nombre}</b></span>}
          </p>
          <div ref={carruselRef} className="flex gap-3 overflow-x-auto no-scrollbar px-5 pb-1 snap-x snap-mandatory">
            {cuentas.map((c) => (
              <button
                key={c.id}
                onClick={() => seleccionarCuenta(c.id)}
                className={`shrink-0 w-40 snap-center transition-transform rounded-[22px] ${cuentaId === c.id ? 'ring-2 ring-accent ring-offset-2 ring-offset-paper' : ''}`}
                style={{ transform: cuentaId === c.id ? 'scale(1)' : 'scale(0.92)' }}
                aria-pressed={cuentaId === c.id}
              >
                <TarjetaCuenta cuenta={c} compacta />
              </button>
            ))}
          </div>
        </div>
      )}

      {esTransferencia && (
        <div className="px-5 mb-5">
          <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">Hacia</p>
          <div className="grid grid-cols-2 gap-2">
            {destinosPosibles.map((c) => (
              <button
                key={c.id}
                onClick={() => setCuentaDestinoId(c.id)}
                aria-pressed={destinoId === c.id}
                className={`rounded-2xl border py-3 px-3 text-left ${
                  destinoId === c.id ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'
                }`}
              >
                <p className="text-sm font-medium truncate">{c.nombre}</p>
                <p className="text-[11px] text-ink-soft mt-0.5">{formatMoneda(c.saldo, c.moneda)}</p>
              </button>
            ))}
          </div>
          {destinosPosibles.find((c) => c.id === destinoId)?.tipo === 'credito' && (
            <p role="note" data-testid="aviso-pago-tarjeta" className="mt-2 rounded-xl bg-accent-soft text-ink p-3 text-xs flex gap-2">
              <Icono icono={Info} tam="sm" className="text-accent mt-0.5" />
              <span>
                <b>Esto no es un gasto nuevo, es pagar lo que ya compraste.</b> Tu deuda en la tarjeta baja y el gasto ya
                lo contaste cuando hiciste la compra. Si pagas el total del extracto antes de la fecha límite, no pagas intereses.
              </span>
            </p>
          )}
          {cuentaActual && destinosPosibles.find((c) => c.id === destinoId)?.moneda !== cuentaActual.moneda && (
            <p className="text-xs text-danger mt-2">Las cuentas tienen monedas distintas; aún no se pueden transferir entre sí.</p>
          )}
        </div>
      )}

      {!esTransferencia && (
      <div className="px-5 mb-5">
        <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">Categoría</p>
        <div className="grid grid-cols-3 gap-2">
          {categoriasRapidas.map((c) => (
            <button
              key={c}
              onClick={() => {
                setCategoria(c)
                setCategoriaAutoDetectada(false)
              }}
              className={`rounded-2xl border py-3 text-sm font-medium ${
                categoria === c ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      )}

      {tipo === 'expense' && !esTransferencia && parches.length > 0 && (
        <div className="px-5 mb-5" data-testid="elegir-parche">
          <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">¿Es de un parche?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Compartir en un parche">
            {[{ id: '', nombre: 'No' }, ...parches].map((p) => (
              <button
                key={p.id || 'no'}
                role="radio"
                aria-checked={parcheId === p.id}
                onClick={() => setParcheId(p.id)}
                className={`rounded-2xl border px-3.5 py-2 text-sm font-medium ${parcheId === p.id ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'}`}
              >
                {p.nombre}
              </button>
            ))}
          </div>
          {parcheId && <p className="text-[11px] text-ink-soft mt-2">Se divide en partes iguales entre quienes están en el parche. Tú pagas todo y ellos te deben su parte.</p>}
        </div>
      )}

      {error && <p role="alert" className="px-5 text-sm text-danger mb-3">{error}</p>}

      {posibleDuplicado && (
        <div className="mx-5 mb-4 rounded-2xl border border-accent bg-accent-soft p-4" role="alert" data-testid="posible-duplicado">
          <p className="text-sm font-semibold">Parece que ya lo tienes</p>
          <p className="text-sm mt-1">{posibleDuplicado}</p>
          <div className="flex flex-col gap-2 mt-3">
            <button
              onClick={esElMismo}
              className="btn btn-primario"
            >
              Es el mismo, no lo agregues
            </button>
            <button
              onClick={() => guardar(true)}
              disabled={guardando}
              className="rounded-xl border border-line bg-paper-raised py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-60"
            >
              {dupInfo?.tipo === 'income' ? 'Es otro ingreso igual, agrégalo' : 'Es otro gasto igual, agrégalo'}
            </button>
          </div>
        </div>
      )}

      <div className="px-5 sticky bottom-0 z-10 bg-paper/95 backdrop-blur pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <button
          onClick={() => guardar()}
          disabled={guardando}
          data-pista="guardar"
          className="btn btn-primario btn-grande w-full active:scale-[0.98] transition-transform"
        >
          {guardando ? 'Guardando...' : esTransferencia ? (destinosPosibles.find((c) => c.id === destinoId)?.tipo === 'credito' ? 'Pagar la tarjeta' : 'Pasar la plata') : 'Guardar movimiento'}
        </button>
        <button onClick={() => volver()} className="w-full text-center text-sm text-ink-soft font-medium min-h-11">
          Cancelar
        </button>
        <p className="text-xs text-ink-soft text-center mt-5">¿Lo pagas cada mes o lo compartes con otros?</p>
        <button onClick={() => navigate('/recurrentes')} className="w-full text-center text-sm text-accent font-medium min-h-11">
          Registrar un pago fijo (cada mes)
        </button>
        <button onClick={() => navigate('/otros')} className="w-full text-center text-sm text-accent font-medium min-h-11">
          Compartir con otros (dividir, vaca, parche)
        </button>
      </div>

      {guiaAbierta && (
        <Suspense fallback={null}>
          <PistasGuiadas
            pasos={PASOS_GUIA}
            etiqueta="Guía para anotar un movimiento"
            onCerrar={(motivo) => {
              setGuiaAbierta(false)
              if (motivo === 'terminado') {
                try { localStorage.setItem(CLAVE_PRACTICA_AGREGAR, '1') } catch { /* sin almacenamiento */ }
              }
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
