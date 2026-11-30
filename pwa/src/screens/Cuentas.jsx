import { useEmbebido } from '../lib/EmbebidoContext'
import { EncabezadoPantalla } from '../lib/AccionesPantallaContext'
import { textoError } from '../lib/textoError'
import { useEffect, useRef, useState } from 'react'
import { EsqueletoLista } from '../components/Esqueletos'
import { EstadoVacio } from '../brand/Marca'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useVolver } from '../lib/useVolver'
import { Link } from 'react-router-dom'
import { useBloqueo } from '../lib/BloqueoContext'
import { etiquetaCuenta, textoActualizado } from '../lib/saldos'
import Ayudita from '../components/Ayudita'
import LineaCuadre from '../components/LineaCuadre'
import DetalleCuenta from '../components/DetalleCuenta'
import { RendimientoCuenta } from '../components/TuPlataTrabajando'
import ResumenSaldo from '../components/ResumenSaldo'
import { ArrowLeft, CreditCard, Pencil, Plus, Trash2, Users, X, Wallet } from 'lucide-react'
import { etiquetaTipo, mismasDelBanco } from '../lib/cuentasBanco'
import { api } from '../lib/api'
import { useCuentas } from '../lib/CuentasContext'
import EnlaceCostos from '../components/EnlaceCostos'
import { useDialogos } from '../lib/DialogosContext'
import { ENTIDADES_FINANCIERAS_CO } from '../lib/entidadesFinancierasCO'
import TarjetaCuenta from '../components/TarjetaCuenta'
import SelectorCuenta, { TIPOS_CUENTA } from '../components/SelectorCuenta'
import AgregarOtraDelBanco from '../components/AgregarOtraDelBanco'
import PanelTarjetaCredito from '../components/PanelTarjetaCredito'
import { agruparCuentas, subtotalGrupo } from '../lib/gruposCuentas'
import AvisoSinTasa from '../components/AvisoSinTasa'
import CamposCuentaNueva, { CAMPOS_VACIOS } from '../components/CamposCuentaNueva'
import { datosCuentaNueva, productoAlterno, validarTarjetaNueva } from '../lib/cuentaNueva'
import BotonOjo from '../components/BotonOjo'
import Hoja from '../components/Hoja'
import { useAlertaVisible } from '../lib/useAlertaVisible'

// Botón pequeño que muestra u oculta contenido secundario (se monta solo al abrir).
function DesplegableMas({ etiqueta, className = '', alAbrir, children }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => { if (!abierto) alAbrir?.(); setAbierto((v) => !v) }}
        aria-expanded={abierto}
        className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 min-h-11"
      >
        {abierto ? 'Ocultar' : etiqueta}
      </button>
      {abierto && children}
    </div>
  )
}

const tipos = [
  { id: 'ahorro', label: 'Cuenta de ahorros' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'credito', label: 'Tarjeta de crédito' },
  { id: 'inversion', label: 'Inversión' },
]

export default function Cuentas() {
  const embebido = useEmbebido()
  const volver = useVolver('/')
  const { cuentas, cargando, error, recargar } = useCuentas()
  const [mostrarForm, setMostrarForm] = useState(false)
  const [editando, setEditando] = useState(null)
  const { fmt } = useBloqueo()
  const grupos = agruparCuentas(cuentas)
  const conTitulos = grupos.length > 1 // con un solo tipo de cuenta no hace falta un encabezado
  const [params, setParams] = useSearchParams()
  const [resumen, setResumen] = useState(null)
  // El detalle se abre con ?cuenta=<id> (así también se llega desde el mazo de Inicio).
  const detalleId = params.get('cuenta')

  function cargarResumen() {
    Promise.resolve().then(() => api.resumenCuentas()).then(setResumen).catch(() => {})
  }
  const [cuadrePorCuenta, setCuadrePorCuenta] = useState({})
  // El cuadre con el banco es el cálculo más caro del servidor (recorre los movimientos de cada cuenta)
  // y solo se ve dentro de «Más de esta cuenta»: se pide la primera vez que alguien lo abre, no al pintar.
  const [verCuadre, setVerCuadre] = useState(false)
  useEffect(() => {
    if (cargando || !verCuadre) return
    let activo = true
    Promise.resolve().then(() => api.cuadreResumen?.()).then((r) => {
      if (!activo || !r?.cuentas) return
      setCuadrePorCuenta(Object.fromEntries(r.cuentas.map((x) => [x.cuenta_id, x])))
    }).catch(() => {})
    return () => { activo = false }
  }, [cuentas, cargando, verCuadre])
  // El encabezado (saldo total / deudas de tarjeta) se vuelve a pedir cada vez que el contexto
  // recarga las cuentas: crear, editar, eliminar o ajustar un saldo lo refresca sin recargar la página.
  // Al abrir NO espera a que lleguen las cuentas: las dos peticiones salen a la vez (antes iban en cascada);
  // cuando las cuentas terminan de llegar no se repite lo que ya se pidió al montar.
  const resumenAlMontar = useRef(false)
  useEffect(() => {
    if (cargando && !resumenAlMontar.current && cuentas.length === 0) {
      resumenAlMontar.current = true
      cargarResumen()
      return
    }
    if (cargando) return
    if (resumenAlMontar.current) {
      resumenAlMontar.current = false
      return
    }
    cargarResumen()
  }, [cuentas, cargando])

  // Abrir el detalle desde la lista agrega una entrada de historial (atrás lo cierra, como
  // en cualquier hoja); cerrarlo con X/Escape/tocar fuera deshace esa entrada. Si se llegó
  // directo con ?cuenta= (mazo de Inicio, enlace) no hay entrada propia: se reemplaza.
  const navigate = useNavigate()
  const location = useLocation()
  function abrirDetalle(id) {
    setParams({ cuenta: id }, { state: { detalleDesdeLista: true } })
  }
  function cerrarDetalle() {
    if (location.state?.detalleDesdeLista) navigate(-1)
    else setParams({}, { replace: true })
  }

  return (
    <div className="flex-1 overflow-y-auto pb-6 screen-enter">
      <EncabezadoPantalla embebido={embebido} className={embebido ? 'px-6 pt-3 flex items-center justify-end gap-2' : 'px-6 pantalla-top pb-2 flex items-center justify-between'}>
        <div className="flex items-center gap-3">
          {!embebido && (<><button onClick={volver} className="w-11 h-11 shrink-0 rounded-full bg-paper-raised border border-line flex items-center justify-center" aria-label="Volver">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-bold">Tus cuentas</h1></>)}
        </div>
        <div className="flex items-center gap-2">
          <BotonOjo />
          <button
            onClick={() => setMostrarForm(true)}
            className="w-11 h-11 rounded-full bg-accent text-paper-raised flex items-center justify-center"
           aria-label="Nueva cuenta">
            <Plus size={20} />
          </button>
        </div>
      </EncabezadoPantalla>

      <p className="mx-6 mt-2 text-xs text-ink-soft">
        Toca una cuenta para ver su detalle.
      </p>

      {resumen && cuentas.length > 0 && (
        <section className="mx-6 mt-3 hero-marca card-marca p-4" aria-label="Saldo actual total">
          <p className="t-kicker">Saldo actual total</p>
          <p className="text-3xl t-display mt-1.5">{fmt(resumen.total_cop)}</p>
          <p className="text-xs mt-1 opacity-85">{resumen.moneda_base && resumen.moneda_base !== 'COP' ? `En ${resumen.moneda_base}` : 'En pesos'} · {textoActualizado(resumen.ultimo_movimiento)}</p>
          <DesplegableMas etiqueta="De dónde sale este número" className="mt-2">
            <ResumenSaldo resumen={resumen} className="mt-3" />
          </DesplegableMas>
        </section>
      )}
      {resumen && (
        <AvisoSinTasa monedas={resumen.monedas_sin_tasa} base={resumen.moneda_base} onResuelto={cargarResumen} className="mx-6 mt-3" />
      )}

      {cargando ? (
        <EsqueletoLista filas={4} className="mx-6 mt-6" etiqueta="Cargando tus cuentas" />
      ) : error ? (
        <div className="mx-6 mt-6 rounded-2xl bg-danger-soft p-6 text-center">
          <p className="text-sm text-danger mb-3">{error}</p>
          <button type="button" onClick={recargar} className="btn btn-secundario btn-sm">Reintentar</button>
        </div>
      ) : cuentas.length === 0 ? (
        <EstadoVacio icono={Wallet} titulo="Aún no tienes cuentas" texto="Tu banco, Nequi, el efectivo o una tarjeta. Agrega la primera con el botón +." className="mx-6 mt-6" />
      ) : (
        <div className="mx-6 mt-4 space-y-3">
          {grupos.map((g) => (
            <section key={g.id} aria-label={g.titulo} className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-x-4 lg:gap-y-3 lg:items-start">
              {conTitulos && (
                <h2 className="lg:col-span-2 t-kicker text-ink-soft pt-1 px-1 flex items-baseline justify-between gap-2" data-testid={`grupo-${g.id}`}>
                  <span>{g.titulo}</span>
                  {subtotalGrupo(g.items) !== null && (
                    <span className="normal-case tracking-normal font-semibold">
                      {g.id === 'tarjetas' ? 'Debes ' : ''}{fmt(g.id === 'tarjetas' ? Math.abs(subtotalGrupo(g.items)) : subtotalGrupo(g.items))}
                    </span>
                  )}
                </h2>
              )}
              {g.items.map((c) => {
            const i = cuentas.indexOf(c)
            return (
            <div key={c.id} className="stagger-item" style={{ '--stagger-i': i }}>
              <button
                type="button"
                onClick={() => abrirDetalle(c.id)}
                className="block w-full text-left transition-[filter] hover:brightness-105"
              >
                <span className="sr-only">Ver detalle de {c.nombre}. </span>
                <TarjetaCuenta cuenta={c} etiqueta={etiquetaCuenta(c).etiqueta} ultimoMovimiento={resumen ? (resumen.ultimo_por_cuenta?.[c.id] ?? null) : undefined} />
              </button>
              {/* Qué significa el número de esta cuenta: saldo disponible (tuyo) vs lo que debes (tarjeta) */}
              {(c.tipo === 'credito' || c.tipo === 'inversion') && (
                <p className="mt-1.5 px-1 text-xs text-ink-soft" data-testid="significado-saldo">
                  {etiquetaCuenta(c).significado} <Ayudita termino={etiquetaCuenta(c).termino} />
                </p>
              )}
              {/* La acción principal (ver movimientos) queda a la vista; lo demás (si coincide con el banco y
                  cuánto rinde) va plegado y solo pide datos al abrirse. */}
              <div className="flex items-center justify-between gap-2">
                <Link to={`/movimientos?cuenta=${c.id}`} className="inline-flex items-center gap-1 text-xs text-accent font-semibold min-h-11 px-1 hover:underline underline-offset-4">
                  Ver sus movimientos
                </Link>
                <button
                  type="button"
                  onClick={() => setEditando(c)}
                  className="w-11 h-11 flex items-center justify-center text-ink-soft"
                  aria-label="Editar cuenta"
                >
                  <Pencil size={16} />
                </button>
              </div>
              <DesplegableMas etiqueta="Más de esta cuenta" className="px-1" alAbrir={() => setVerCuadre(true)}>
                {/* Estado de cuadre con el banco, sin ir a buscarlo a «Traer movimientos» */}
                <LineaCuadre item={cuadrePorCuenta[c.id]} className="mt-2" />
                {/* Cuentas de ahorros: cuánto rinde (estimado) y cajitas */}
                {c.tipo === 'ahorro' && <RendimientoCuenta cuentaId={c.id} />}
              </DesplegableMas>
              {/* Las cuentas de crédito son tarjetas reales: cupo, corte y pago */}
              {c.tipo === 'credito' && <PanelTarjetaCredito cuenta={c} onCambio={recargar} />}
            </div>
            )
              })}
            </section>
          ))}

          <EnlaceCostos className="" />

          <Link
            to="/compartir"
            className="flex items-center justify-center gap-2 text-sm text-accent font-medium py-2 min-h-[44px]"
          >
            <Users size={16} /> Dar acceso a mis cuentas (pareja o familia)
          </Link>
        </div>
      )}

      {detalleId && cuentas.some((c) => c.id === detalleId) && (
        <DetalleCuenta
          cuentaId={detalleId}
          onClose={cerrarDetalle}
          onCambio={() => {
            recargar() // al cambiar las cuentas, el efecto de arriba refresca también el resumen
          }}
        />
      )}

      {mostrarForm && (
        <FormCuenta
          onClose={() => setMostrarForm(false)}
          onGuardada={() => {
            setMostrarForm(false)
            recargar()
          }}
        />
      )}

      {editando && (
        <FormCuenta
          cuenta={editando}
          onClose={() => setEditando(null)}
          onGuardada={() => {
            setEditando(null)
            recargar()
          }}
          onEliminada={() => {
            setEditando(null)
            recargar()
          }}
        />
      )}
    </div>
  )
}


function FormCuenta({ cuenta, onClose, onGuardada, onEliminada }) {
  const esEdicion = !!cuenta
  const [nombre, setNombre] = useState(cuenta?.nombre || '')
  const [tipo, setTipo] = useState(cuenta?.tipo || 'ahorro')
  const [icono, setIcono] = useState(cuenta?.icono || '🏦')
  const [moneda, setMoneda] = useState(cuenta?.moneda || 'COP')
  const [campos, setCampos] = useState(CAMPOS_VACIOS)
  const [alias, setAlias] = useState(cuenta?.alias_tarjeta || '')
  const { cuentas: todas = [], recargar: recargarCuentas } = useCuentas() || {}
  // Banco elegido con los chips: tras crear la cuenta se ofrece la otra del mismo banco (ahorros <-> tarjeta).
  const [banco, setBanco] = useState('')
  const [creada, setCreada] = useState(null) // { banco, tipo, nombre }
  const [hechos, setHechos] = useState({ banco: '', tipos: [] })
  const [version, setVersion] = useState(0)
  // Otras cuentas del mismo banco (ahorros + tarjeta): ahí el alias/últimos 4 dígitos es lo que desempata.
  const hermanas = cuenta ? mismasDelBanco(cuenta, todas).filter((c) => c.id !== cuenta.id) : []
  const [guardando, setGuardando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [error, setError] = useState('')
  const refError = useAlertaVisible(error)
  const { confirmar, avisar } = useDialogos()

  async function guardar() {
    setError('')
    if (!nombre.trim()) return setError('Elige tu banco o escribe un nombre para tu cuenta, por ejemplo «Nequi».')
    if (!esEdicion && tipo === 'credito') {
      const problema = validarTarjetaNueva(campos)
      if (problema) return setError(problema)
    }

    setGuardando(true)
    try {
      if (esEdicion) {
        await api.editarCuenta(cuenta.id, { nombre: nombre.trim(), tipo, icono, alias_tarjeta: alias.trim() })
        avisar?.('Listo: guardamos los cambios de tu cuenta.', 'ok')
      } else {
        await api.crearCuenta(datosCuentaNueva({ nombre, tipo, icono, moneda, alias, ...campos }))
        avisar?.(`Listo: tu cuenta «${nombre.trim()}» quedó creada.`, 'ok')
        const tiposDelBanco = hechos.banco === banco ? hechos.tipos : []
        if (banco && productoAlterno(tipo) && !tiposDelBanco.includes(productoAlterno(tipo))) {
          // La lista de atrás ya se actualiza; la hoja sigue abierta para ofrecer «la otra» del banco.
          setHechos({ banco, tipos: [...tiposDelBanco, tipo] })
          setCreada({ banco, tipo, nombre: nombre.trim() })
          recargarCuentas?.()
          return
        }
      }
      onGuardada()
    } catch (err) {
      setError(textoError(err, 'guardar la cuenta'))
    } finally {
      setGuardando(false)
    }
  }

  async function eliminar() {
    const ok = await confirmar('Solo se puede eliminar si no tiene movimientos. Si tiene, primero bórralos o muévelos a otra cuenta.', {
      titulo: `¿Eliminar "${cuenta.nombre}"?`,
      confirmarTexto: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    setEliminando(true)
    setError('')
    try {
      await api.eliminarCuenta(cuenta.id)
      onEliminada()
    } catch (err) {
      setError(err.message || 'No pudimos eliminar la cuenta. Si tiene movimientos, primero bórralos o muévelos a otra cuenta.')
      setEliminando(false)
    }
  }

  function agregarOtra() {
    const alterno = productoAlterno(creada.tipo)
    const t = TIPOS_CUENTA.find((x) => x.id === alterno)
    setTipo(alterno)
    setIcono(t.icono)
    setNombre(`${creada.banco}${t.sufijo}`)
    setCampos(CAMPOS_VACIOS)
    setAlias('')
    setError('')
    setCreada(null)
    setVersion((v) => v + 1)
  }

  if (creada) {
    return (
      <Hoja onCerrar={onClose} ariaLabel="Cuenta creada">
        <AgregarOtraDelBanco
          banco={creada.banco}
          tipoCreado={creada.tipo}
          nombreCreada={creada.nombre}
          onAgregar={agregarOtra}
          onListo={onClose}
        />
      </Hoja>
    )
  }

  return (
    <Hoja onCerrar={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">{esEdicion ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-paper-raised border border-line flex items-center justify-center" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>

      {esEdicion ? (
        <>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre de la cuenta (ej. Bancolombia Ahorro)"
            aria-label="Nombre de la cuenta"
            list="entidades-financieras-co-cuentas"
            className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm outline-none focus:border-accent mb-3"
          />
          <datalist id="entidades-financieras-co-cuentas">
            {ENTIDADES_FINANCIERAS_CO.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-2 mb-4">
            {tipos.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tipo === t.id}
                onClick={() => setTipo(t.id)}
                className={`rounded-2xl border py-3 text-sm font-medium min-h-[44px] ${
                  tipo === t.id ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="mb-4">
          <SelectorCuenta
            key={version}
            bancoInicial={version > 0 ? banco : ''}
            onBanco={setBanco}
            nombre={nombre}
            setNombre={setNombre}
            tipo={tipo}
            setTipo={setTipo}
            setIcono={setIcono}
            moneda={moneda}
            setMoneda={setMoneda}
          />
        </div>
      )}

      {!esEdicion && (
        <CamposCuentaNueva tipo={tipo} valores={campos} onCambio={setCampos} />
      )}

      <label className="block mb-4">
        <span className="text-xs font-medium text-ink-soft">Nombre de la tarjeta en tu celular (opcional)</span>
        <input
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          maxLength={120}
          placeholder="ej. Visa Bancolombia, 1234"
          aria-label="Alias de tarjeta"
          className="w-full mt-1 rounded-2xl border border-line bg-paper-raised px-4 py-3 text-sm outline-none focus:border-accent"
        />
        <span className="block text-[11px] text-ink-soft mt-1">
          Sirve para que los pagos con el celular lleguen a esta cuenta. Escribe el nombre que ves en Wallet o los
          últimos 4 números de la tarjeta.
        </span>
        {hermanas.length > 0 && (
          <span className="flex items-start gap-1.5 text-[11px] font-medium text-accent mt-1.5" data-testid="aviso-alias-banco">
            <CreditCard size={16} className="shrink-0" aria-hidden="true" />
            <span>
              Tienes más de una cuenta de este banco ({hermanas.map((c) => `${c.nombre}: ${etiquetaTipo(c) || 'otra'}`).join(', ')}).
              Para que CuadraMe no se confunda, escribe aquí los últimos 4 dígitos de ESTA tarjeta (ej. «Visa 1234»).
            </span>
          </span>
        )}
      </label>

      {esEdicion && (
        <p className="text-xs text-ink-soft mb-4">
          El saldo se ajusta solo registrando movimientos, no se edita aquí directamente.
        </p>
      )}

      {error && <p ref={refError} role="alert" className="text-sm text-danger mb-3">{error}</p>}

      <button
        onClick={guardar}
        disabled={guardando}
        className="btn btn-primario btn-grande w-full"
      >
        {guardando ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear cuenta'}
      </button>

      {esEdicion && (
        <button
          onClick={eliminar}
          disabled={eliminando}
          className="w-full flex items-center justify-center gap-1.5 mt-3 text-sm text-danger font-medium disabled:opacity-60"
        >
          <Trash2 size={16} /> {eliminando ? 'Eliminando...' : 'Eliminar cuenta'}
        </button>
      )}
    </Hoja>
  )
}
