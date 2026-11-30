import { useEmbebido } from '../lib/EmbebidoContext'
import { EncabezadoPantalla } from '../lib/AccionesPantallaContext'
import { textoError } from '../lib/textoError'
import { useEffect, useState } from 'react'
import { EsqueletoLista } from '../components/Esqueletos'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeftRight, CalendarClock, CheckCircle2, ChevronRight, HandCoins, PieChart, Plus, SlidersHorizontal, Trash2, TriangleAlert, TrendingUp, X } from 'lucide-react'
import { EstadoVacio } from '../brand/Marca'
import { formatCOP, formatPorcentaje } from '../lib/format'
import { api } from '../lib/api'
import { visto } from '../lib/ultimoVisto'
import GraficoTendencia from '../components/GraficoTendencia'
import { useCategorias } from '../lib/CategoriasContext'
import BarraProgreso from '../components/BarraProgreso'
import BarraProyeccion from '../components/BarraProyeccion'
import ConfigPlanificacion from '../components/ConfigPlanificacion'
import SugerenciaIngreso from '../components/SugerenciaIngreso'
import { OfrecerPrimeraMeta } from '../components/FormMeta'
import { PERIODOS, etiquetaPeriodo, textoRango } from '../lib/planificacion'
import Hoja from '../components/Hoja'
import Ayudita from '../components/Ayudita'
import InputMonto from '../components/InputMonto'
import SeccionPlegable from '../components/SeccionPlegable'
import VerMas from '../components/VerMas'
import DesgloseSubcategorias from '../components/DesgloseSubcategorias'
import { useDialogos } from '../lib/DialogosContext'

// Cuántos presupuestos se ven de entrada; el resto queda tras «Ver más».
const MAX_VISIBLES = 4
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

// Gasto del mes por categoría, a partir del reporte mensual.
function gastosDe(reporte) {
  const gastos = {}
  ;(reporte?.top_categorias || []).forEach((c) => {
    gastos[c.categoria] = c.monto
  })
  return gastos
}

export default function Presupuesto() {
  const embebido = useEmbebido()
  const { avisar } = useDialogos() || {}
  // Lo último visto pinta la pantalla al instante; lo nuevo llega y la actualiza sola (sin esqueleto).
  const [previo] = useState(() => {
    const ps = visto.presupuestos()
    const reporte = visto.reporteMensual()
    if (!ps || !reporte) return null
    return {
      ps,
      reporte,
      tend: visto.tendencias(12) ?? null,
      flujo: visto.flujoCajaFuturo() ?? null,
      proy: visto.proyeccionPresupuestos() ?? null,
    }
  })
  const [presupuestos, setPresupuestos] = useState(previo?.ps || [])
  const [gastosPorCategoria, setGastosPorCategoria] = useState(() => gastosDe(previo?.reporte))
  const [tendencias, setTendencias] = useState(previo?.tend || null)
  const [flujoCaja, setFlujoCaja] = useState(previo?.flujo || null)
  const [cargando, setCargando] = useState(!previo)
  const [yaCargo, setYaCargo] = useState(!!previo)
  const [errorCarga, setErrorCarga] = useState('')
  const [mostrarForm, setMostrarForm] = useState(false)
  const [mostrarMover, setMostrarMover] = useState(false)
  const [animarBarras, setAnimarBarras] = useState(false)
  const [proyecciones, setProyecciones] = useState(() => {
    const porId = {}
    ;(previo?.proy?.items || []).forEach((i) => {
      porId[i.presupuesto_id] = i
    })
    return porId
  })
  const [configPlan, setConfigPlan] = useState(previo?.proy?.config || null)
  const [mostrarConfig, setMostrarConfig] = useState(false)
  const [mostrarIngreso, setMostrarIngreso] = useState(false)

  useEffect(() => {
    if (cargando) return
    const t = setTimeout(() => setAnimarBarras(true), 60)
    return () => clearTimeout(t)
  }, [cargando])

  useEffect(() => {
    cargar()
  }, [])

  async function cargar() {
    // Solo la primera vez hay esqueleto; al recargar (tras borrar, crear...) se queda lo que ya se ve.
    if (!yaCargo) setCargando(true)
    setErrorCarga('')
    try {
      const [ps, reporte, tend, flujo, proy] = await Promise.all([
        api.presupuestos(),
        api.reporteMensual(),
        api.tendencias(12), // 12 meses una sola vez; la gráfica recorta a 3/6/12 en el cliente
        api.flujoCajaFuturo(),
        // Si la proyección falla, la pantalla sigue funcionando como antes.
        api.proyeccionPresupuestos().catch(() => null),
      ])
      setPresupuestos(ps)
      setGastosPorCategoria(gastosDe(reporte))
      setTendencias(tend)
      setFlujoCaja(flujo)
      const porId = {}
      ;(proy?.items || []).forEach((i) => {
        porId[i.presupuesto_id] = i
      })
      setProyecciones(porId)
      setConfigPlan(proy?.config || null)
    } catch (err) {
      // Antes se tragaba el fallo y parecía «aún no tienes presupuestos»: ahora se dice la verdad y se puede reintentar
      setErrorCarga(err?.message || 'No pudimos cargar tu presupuesto. Revisa tu conexión e intenta de nuevo.')
    }
    setYaCargo(true)
    setCargando(false)
  }

  async function eliminar(id) {
    const original = presupuestos.find((x) => x.id === id)
    try {
      await api.eliminarPresupuesto(id)
    } catch (err) {
      avisar?.(err.message || 'No pudimos quitar el presupuesto. Intenta de nuevo.')
      return
    }
    cargar()
    if (!original) return
    avisar?.(`Quitamos el presupuesto de ${original.categoria}.`, 'ok', {
      accion: {
        texto: 'Deshacer',
        onClick: async () => {
          try {
            await api.crearPresupuesto({ categoria: original.categoria, limite: original.limite, periodo: original.periodo || 'monthly' })
            cargar()
          } catch (err) {
            avisar?.(err.message || 'No pudimos devolverlo. Créalo de nuevo con «+».')
          }
        },
      },
    })
  }

  return (
    <div className="flex-1 overflow-y-auto pb-6 screen-enter pantalla-ancha">
      <EncabezadoPantalla embebido={embebido} className={embebido ? 'px-6 pt-3 flex items-center justify-end gap-2' : 'px-6 pantalla-top pb-2 flex items-center justify-between'}>
        {!embebido && <h1 className="text-2xl font-bold">Presupuesto</h1>}
        <div className="flex items-center gap-2">
          {presupuestos.length > 1 && (
            <button
              onClick={() => setMostrarMover(true)}
              className="w-11 h-11 rounded-full bg-paper-raised border border-line flex items-center justify-center"
              aria-label="Pasar plata de un presupuesto a otro"
            >
              <ArrowLeftRight size={20} className="text-ink-soft" />
            </button>
          )}
          <button
            onClick={() => setMostrarForm(true)}
            className="w-11 h-11 rounded-full bg-accent text-paper-raised flex items-center justify-center"
           aria-label="Crear un presupuesto">
            <Plus size={20} />
          </button>
        </div>
      </EncabezadoPantalla>

      {/* ≥1024 px: resumen/proyección a la izquierda, categorías a la derecha */}
      <div className="dos-col dos-col-6-5">
      <div className="col lg:col-start-2 lg:row-start-1">
      {cargando ? (
        <EsqueletoLista filas={4} className="mx-5 mt-4" etiqueta="Cargando tu presupuesto" />
      ) : errorCarga && presupuestos.length === 0 ? (
        <div className="mx-5 mt-4 rounded-2xl bg-danger-soft p-6 text-center" role="alert">
          <p className="text-sm text-danger mb-3">{errorCarga}</p>
          <button type="button" onClick={cargar} className="btn btn-secundario btn-sm">Reintentar</button>
        </div>
      ) : presupuestos.length === 0 ? (
        <EstadoVacio
          icono={TrendingUp}
          titulo="Aún no tienes presupuestos"
          texto="Un presupuesto es lo máximo que quieres gastar en algo, por ejemplo $400.000 en comida este mes. Te avisamos antes de pasarte."
          className="mx-6 mt-6"
        >
          <button
            onClick={() => setMostrarForm(true)}
            className="btn btn-primario btn-sm mt-4"
          >
            Crear mi primer presupuesto
          </button>
        </EstadoVacio>
      ) : (
        (() => {
          const conDatos = presupuestos.map((p) => {
            // Con proyección, el gasto y el límite son los de SU periodo (quincena,
            // semana...) e incluyen el sobrante arrastrado; sin ella, el mes de siempre.
            const proy = proyecciones[p.id]
            const gastado = proy ? proy.gastado : gastosPorCategoria[p.categoria] || 0
            const limiteEfectivo = proy ? proy.limite : p.limite + (p.sobre_ajuste || 0)
            const pctReal = (gastado / limiteEfectivo) * 100
            return { ...p, proy, gastado, limite: limiteEfectivo, pctReal, pct: Math.min(100, Math.round(pctReal)) }
          })
          const limiteTotal = conDatos.reduce((s, p) => s + p.limite, 0)
          const gastadoTotal = conDatos.reduce((s, p) => s + p.gastado, 0)
          const pctGeneral = limiteTotal > 0 ? Math.min(100, Math.round((gastadoTotal / limiteTotal) * 100)) : 0
          const colorNivel = pctGeneral >= 100 ? 'var(--color-danger)' : pctGeneral >= 80 ? 'var(--color-accent-2)' : 'var(--color-accent)'
          const queda = limiteTotal - gastadoTotal
          // Lo más urgente arriba: primero lo excedido, luego lo que anda en «ojo» y al final lo que va bien; dentro de cada grupo, lo más cargado.
          const ordenados = [...conDatos].sort((a, b) => nivelPresupuesto(a) - nivelPresupuesto(b) || (b.pctReal || 0) - (a.pctReal || 0))
          const principales = ordenados.slice(0, MAX_VISIBLES)
          const otros = ordenados.slice(MAX_VISIBLES)
          const tarjeta = (p, i) => (
            <TarjetaPresupuesto key={p.id} p={p} i={i} animarBarras={animarBarras} onQuitar={() => eliminar(p.id)} />
          )

          return (
            <div className="mx-6 mt-4">
              {/* Lo esencial: cuánto queda para gastar */}
              <div className="rounded-2xl bg-paper-raised border border-line p-4">
                <p className="text-xs text-ink-soft">{queda >= 0 ? 'Te queda para gastar' : 'Te pasaste por'}</p>
                <p className={`text-2xl font-bold mt-0.5 ${queda < 0 ? 'text-danger' : ''}`} data-testid="queda-total">
                  {formatCOP(Math.abs(queda))}
                </p>
                <BarraProgreso
                  pct={animarBarras ? pctGeneral : 0}
                  color={colorNivel}
                  label="Uso general del presupuesto del mes"
                  texto={`${formatPorcentaje(pctGeneral)} usado`}
                  className="h-2 rounded-full bg-line overflow-hidden mt-3"
                />
                <p className="text-xs text-ink-soft mt-2">
                  Llevas {formatCOP(gastadoTotal)} de {formatCOP(limiteTotal)}, que es la suma de todos tus presupuestos.
                </p>
              </div>

              {/* Categorías, las más cargadas primero */}
              <div className="mt-3 space-y-3 md:space-y-0 md:grid md:grid-cols-2 md:gap-3 md:items-start lg:block lg:space-y-3">
                {principales.map(tarjeta)}
              </div>
              {otros.length > 0 && (
                <div className="-mx-5">
                  <VerMas titulo={`los otros ${otros.length} presupuestos`}>
                    <div className="mx-5 mt-3 space-y-3 md:space-y-0 md:grid md:grid-cols-2 md:gap-3 md:items-start lg:block lg:space-y-3">{otros.map((p, i) => tarjeta(p, i))}</div>
                  </VerMas>
                </div>
              )}
            </div>
          )
        })()
      )}
      </div>
      <div className="col lg:col-start-1 lg:row-start-1">
      <div className="px-6 pt-2 flex gap-2">
        <button
          onClick={() => setMostrarIngreso(true)}
          className="chip font-semibold"
        >
          <HandCoins size={16} className="text-accent" /> Repartir mi ingreso
        </button>
        <button
          onClick={() => setMostrarConfig(true)}
          className="chip font-semibold"
        >
          <SlidersHorizontal size={16} className="text-ink-soft" /> Ajustes
        </button>
      </div>

      <Link
        to="/informe"
        className="mx-6 mt-4 card-marca bg-accent-soft border border-accent/20 p-3.5 flex items-center gap-3"
      >
        <span className="w-10 h-10 rounded-xl bg-paper-raised flex items-center justify-center shrink-0">
          <PieChart size={20} className="text-accent" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-semibold">En qué gasto mi plata</p>
          <p className="text-xs text-ink mt-0.5">Por tipo de gasto y por lugar, comparado con el mes anterior</p>
        </div>
        <ChevronRight size={16} className="text-ink-soft shrink-0" />
      </Link>

      {!cargando && (tendencias || (flujoCaja && flujoCaja.meses.length > 0)) && (
      <SeccionPlegable
        id="presupuesto-proyecciones"
        titulo="Cómo vas en el tiempo"
        icono={TrendingUp}
        className="mx-6 mt-4 rounded-2xl bg-paper-raised border border-line overflow-hidden"
      >
      {tendencias && (
        <section className="mt-3 rounded-2xl bg-paper-raised border border-line p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={16} className="text-ink-soft" />
            <p className="text-sm font-semibold">Cuánto gastas cada mes</p>
          </div>
          <p className="text-xs text-ink-soft mb-2">Cada barra es el total que gastaste en ese mes.</p>
          <GraficoTendencia meses={tendencias.meses ?? []} />

          {tendencias.proyeccion && (
          <div className="mt-4 pt-4 border-t border-line">
            <p className="text-xs text-ink-soft">Lo que gastarías este mes, a este ritmo <Ayudita termino="proyeccion" /></p>
            <p className="text-xl font-bold mt-0.5">
              {formatCOP(tendencias.proyeccion.gasto_proyectado_mes)}
            </p>
            <p className="text-xs text-ink-soft mt-0.5">
              Al ritmo de {formatCOP(tendencias.proyeccion.ritmo_diario)}/día, con{' '}
              {tendencias.proyeccion.dias_restantes_mes} días restantes
            </p>
          </div>
          )}
        </section>
      )}

      {flujoCaja && flujoCaja.meses.length > 0 && (
        <section className="mt-3 rounded-2xl bg-paper-raised border border-line p-4">
          <div className="flex items-center gap-2 mb-3">
            <CalendarClock size={16} className="text-ink-soft" />
            <p className="text-sm font-semibold">Cuánto tendrías en los próximos meses</p>
          </div>
          <div className="flex items-stretch gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-ink-soft">Hoy</p>
              <p className="text-sm font-bold truncate">{formatCOP(flujoCaja.saldo_actual)}</p>
            </div>
            {flujoCaja.meses.map((m) => (
              <div key={m.mes} className="flex-1 min-w-0">
                <p className="text-xs text-ink-soft">{MESES_CORTOS[parseInt(m.mes.split('-')[1], 10) - 1]}</p>
                <p className={`text-sm font-bold truncate ${m.saldo_proyectado < 0 ? 'text-danger' : ''}`}>
                  {formatCOP(m.saldo_proyectado)}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-soft mt-3">
            Es un cálculo con tus pagos fijos y lo que sueles gastar. No es una promesa.
          </p>
          <Link to="/recurrentes" className="inline-flex items-center gap-1 text-xs text-accent font-semibold mt-1 min-h-11 hover:underline underline-offset-4">
            Ver tus pagos fijos <ChevronRight size={16} />
          </Link>
        </section>
      )}
      </SeccionPlegable>
      )}

      </div>
      </div>

      {mostrarConfig && (
        <ConfigPlanificacion
          presupuestos={presupuestos}
          onClose={() => setMostrarConfig(false)}
          onGuardado={() => {
            setMostrarConfig(false)
            cargar()
          }}
        />
      )}

      <OfrecerPrimeraMeta className="mx-6 mt-4 flex justify-center" />

      {mostrarIngreso && <SugerenciaIngreso onClose={() => setMostrarIngreso(false)} onAplicado={cargar} />}

      {mostrarForm && (
        <FormPresupuesto
          periodoInicial={configPlan?.periodo_defecto || 'monthly'}
          onClose={() => setMostrarForm(false)}
          onGuardado={() => {
            setMostrarForm(false)
            cargar()
          }}
        />
      )}

      {mostrarMover && (
        <FormMoverSobre
          presupuestos={presupuestos}
          onClose={() => setMostrarMover(false)}
          onMovido={() => {
            setMostrarMover(false)
            cargar()
          }}
        />
      )}
    </div>
  )
}

/** 0 = excedido, 1 = ojo (cerca del límite o en riesgo según la proyección), 2 = va bien. Ordena las tarjetas y pinta la etiqueta. */
export function nivelPresupuesto(p) {
  const sobrepasado = p.pctReal > 100
  const cerca = !sobrepasado && p.pct >= p.alerta_pct
  const riesgo = !!p.proy && (p.proy.estado === 'excedido' || p.proy.estado === 'en_riesgo')
  if (sobrepasado || p.proy?.estado === 'excedido') return 0
  if (cerca || riesgo) return 1
  return 2
}

// Una tarjeta por presupuesto. A la vista, SIEMPRE lo mismo y en el mismo sitio: gastado · límite · disponible, la barra con su
// porcentaje y el estado (con icono y palabra, no solo color). Lo demás (aviso del ritmo si no va bien, desglose, sobrante,
// ajustes, ver los movimientos y quitar el presupuesto) queda detrás de «Ver detalle»: quitar es una acción rara y no debe
// estar a un toque de distancia en cada tarjeta (sigue teniendo «Deshacer»).
function TarjetaPresupuesto({ p, i, animarBarras, onQuitar }) {
  const [detalle, setDetalle] = useState(false)
  const sobrepasado = p.pctReal > 100
  const cercaDelLimite = !sobrepasado && p.pct >= p.alerta_pct
  const { iconoDe } = useCategorias() || {}
  const nivel = nivelPresupuesto(p)
  const estado = [
    { texto: 'Excedido', clase: 'bg-danger/10 text-danger', Icono: AlertTriangle },
    { texto: 'Ojo', clase: 'bg-accent-2/20 text-gold', Icono: TriangleAlert },
    { texto: 'Vas bien', clase: 'bg-cuadra/10 text-cuadra', Icono: CheckCircle2 },
  ][nivel]
  const disponible = p.limite - p.gastado
  const hayAviso = !!(p.proy && p.proy.mensaje && nivel < 2) || (!p.proy && (sobrepasado || cercaDelLimite))
  const idDetalle = `detalle-presupuesto-${p.id}`
  return (
    <div className="rounded-2xl bg-paper-raised border border-line p-4 stagger-item" style={{ '--stagger-i': i }} data-estado={nivel}>
      <div className="flex items-center gap-3">
        {iconoDe && (
          <span className="w-10 h-10 rounded-xl shrink-0 bg-accent-soft flex items-center justify-center text-lg" aria-hidden="true">{iconoDe(p.categoria)}</span>
        )}
        <p className="min-w-0 flex-1 text-sm font-semibold">
          {p.categoria}
          {p.proy && p.proy.periodo !== 'monthly' && (
            <span className="block text-xs font-medium text-ink-soft" data-testid="chip-periodo">
              {etiquetaPeriodo(p.proy.periodo)} · {textoRango(p.proy.inicio, p.proy.fin)}
            </span>
          )}
        </p>
        <span className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${estado.clase}`} data-testid="estado-presupuesto">
          <estado.Icono size={16} aria-hidden="true" />
          {estado.texto}
        </span>
      </div>

      {/* Las tres cifras que importan, alineadas igual en todas las tarjetas */}
      <dl className="mt-3 flex flex-wrap gap-x-2 gap-y-2" data-testid="gastado-limite">
        <div className="flex-1 basis-[5.5rem]">
          <dt className="text-xs text-ink-soft">Llevas</dt>
          <dd className="text-sm font-bold tabular-nums whitespace-nowrap">{formatCOP(p.gastado)}</dd>
        </div>
        <div className="flex-1 basis-[5.5rem]">
          <dt className="text-xs text-ink-soft">Límite</dt>
          <dd className="text-sm font-semibold tabular-nums whitespace-nowrap text-ink-soft">{formatCOP(p.limite)}</dd>
        </div>
        <div className="flex-1 basis-[5.5rem] text-right">
          <dt className="text-xs text-ink-soft">{disponible >= 0 ? 'Te queda' : 'Te pasaste'}</dt>
          <dd className={`text-sm font-bold tabular-nums whitespace-nowrap ${disponible < 0 ? 'text-danger' : ''}`}>{formatCOP(Math.abs(disponible))}</dd>
        </div>
      </dl>

      <div className="mt-2.5">
        {p.proy && p.proy.estado !== 'sin_limite' ? (
          <BarraProyeccion item={p.proy} animar={animarBarras} />
        ) : (
          <BarraProgreso
            pct={animarBarras ? p.pct : 0}
            label={`Gastado en ${p.categoria}`}
            texto={`${formatPorcentaje(p.pct)} de lo que pusiste`}
            color={sobrepasado ? 'var(--color-danger)' : cercaDelLimite ? 'var(--color-accent-2)' : 'var(--color-accent)'}
          />
        )}
        <p className="mt-1 text-xs text-ink-soft tabular-nums">{formatPorcentaje(p.pctReal > 999 ? 999 : Math.round(p.pctReal || 0))} usado</p>
      </div>

      {/* El aviso solo cuando hay algo que decir (ojo, en riesgo o excedido); si vas bien, el mensaje del ritmo está en el detalle */}
      {hayAviso && (
        <p
          className={`text-xs mt-1.5 ${nivel === 0 ? 'text-danger' : 'text-ink-soft'}`}
          data-testid="mensaje-proyeccion"
        >
          {p.proy?.mensaje ||
            (sobrepasado
              ? `Te pasaste por ${formatCOP(p.gastado - p.limite)}: ajusta el resto del mes para compensarlo`
              : `Te quedan ${formatCOP(Math.max(0, p.limite - p.gastado))} para no pasarte este mes`)}
        </p>
      )}

      <button
        type="button"
        onClick={() => setDetalle((v) => !v)}
        aria-expanded={detalle}
        aria-controls={idDetalle}
        className="inline-flex items-center gap-1 text-xs text-accent font-semibold mt-1 min-h-11 hover:underline underline-offset-4"
      >
        {detalle ? 'Ver menos' : 'Ver detalle'}
        <ChevronRight size={16} className={detalle ? 'rotate-90' : ''} aria-hidden="true" />
      </button>
      {detalle && (
        <div id={idDetalle} className="border-t border-line pt-2">
          {!hayAviso && p.proy && p.proy.mensaje && (
            <p className="text-xs text-ink-soft mb-1" data-testid="mensaje-proyeccion">{p.proy.mensaje}</p>
          )}
          {p.sobre_ajuste !== 0 && (
            <p className={`text-xs ${p.sobre_ajuste > 0 ? 'text-gold' : 'text-ink-soft'}`}>
              {p.sobre_ajuste > 0
                ? `Le pasaste ${formatCOP(p.sobre_ajuste)} desde otro presupuesto.`
                : `Le quitaste ${formatCOP(Math.abs(p.sobre_ajuste))} para pasarlos a otro presupuesto.`}
            </p>
          )}
          {p.proy && p.proy.arrastre > 0 && (
            <p className="text-xs text-gold mt-1">
              Incluye {formatCOP(p.proy.arrastre)} que te sobraron del periodo anterior <Ayudita termino="sobrante" />
            </p>
          )}
          <DesgloseSubcategorias categoria={p.categoria} />
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <Link
              to={`/movimientos?cat=${encodeURIComponent(p.categoria)}`}
              className="inline-flex items-center gap-1 text-xs text-accent font-semibold min-h-11 hover:underline underline-offset-4"
            >
              Ver en qué lo gastaste <ChevronRight size={16} aria-hidden="true" />
            </Link>
            {/* Acción rara y destructiva: terciaria, dentro del detalle, con «Deshacer» al quitar */}
            <button
              type="button"
              onClick={onQuitar}
              aria-label={`Quitar el presupuesto de ${p.categoria}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger min-h-11 px-1"
            >
              <Trash2 size={16} aria-hidden="true" /> Quitar presupuesto
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FormPresupuesto({ onClose, onGuardado, periodoInicial = 'monthly' }) {
  const { avisar } = useDialogos() || {}
  const { nombres, nombresPresupuesto } = useCategorias()
  const categoriasSugeridas = (nombresPresupuesto || nombres).filter((c) => c !== 'Ingresos' && c !== 'Transferencias')
  const [categoria, setCategoria] = useState('')
  const [limite, setLimite] = useState('')
  const [periodo, setPeriodo] = useState(periodoInicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar() {
    setError('')
    if (!categoria) return setError('Elige en qué quieres poner el tope, por ejemplo Comida.')
    if (!limite || Number(limite) <= 0) return setError('Escribe cuánto es lo máximo que quieres gastar, solo números. Por ejemplo 500000.')

    setGuardando(true)
    try {
      await api.crearPresupuesto({ categoria, limite: Number(limite), periodo })
      avisar?.(`Listo: presupuesto de ${categoria} guardado. Te avisamos antes de pasarte.`, 'ok')
      onGuardado()
    } catch (err) {
      setError(textoError(err, 'guardarlo'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Hoja onCerrar={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Nuevo presupuesto</h2>
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-paper-raised border border-line flex items-center justify-center" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>

      <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">¿En qué quieres poner un tope?</p>
      <div className="grid grid-cols-3 gap-2 mb-4">
        {categoriasSugeridas.map((c) => (
          <button
            key={c}
            onClick={() => setCategoria(c)}
            className={`rounded-2xl border py-3 text-sm font-medium ${
              categoria === c ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">¿Cada cuánto?</p>
      <div className="grid grid-cols-3 gap-2 mb-4">
        {PERIODOS.map((pe) => (
          <button
            key={pe.valor}
            onClick={() => setPeriodo(pe.valor)}
            className={`rounded-2xl border py-2.5 text-sm font-medium ${
              periodo === pe.valor ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-paper-raised'
            }`}
          >
            {pe.etiqueta}
          </button>
        ))}
      </div>

      <p className="text-xs text-ink-soft mb-1">
        ¿Cuánto es lo máximo que quieres gastar? Te avisamos antes de pasarte. <Ayudita termino="limite-presupuesto" />
      </p>
      <InputMonto entero
        value={limite}
        onValor={setLimite}
        placeholder="Ej. 500000"
        aria-label="Lo máximo que quieres gastar"
        className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm outline-none focus:border-accent mb-4"
      />

      {error && <p role="alert" className="text-sm text-danger mb-3">{error}</p>}

      <button
        onClick={guardar}
        disabled={guardando}
        className="btn btn-primario btn-grande w-full"
      >
        {guardando ? 'Guardando...' : 'Guardar presupuesto'}
      </button>
    </Hoja>
  )
}

function FormMoverSobre({ presupuestos, onClose, onMovido }) {
  const { avisar } = useDialogos() || {}
  const [origenId, setOrigenId] = useState(presupuestos[0]?.id || '')
  const [destinoId, setDestinoId] = useState(presupuestos[1]?.id || '')
  const [monto, setMonto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar() {
    setError('')
    if (origenId === destinoId) return setError('Elige dos presupuestos distintos: uno de donde sale y otro a donde llega.')
    if (!monto || Number(monto) <= 0) return setError('Escribe cuánto quieres pasar, solo números. Por ejemplo 50000.')

    setGuardando(true)
    try {
      await api.moverSobre(origenId, destinoId, Number(monto))
      avisar?.('Listo: pasamos la plata entre tus presupuestos.', 'ok')
      onMovido()
    } catch (err) {
      setError(err.message || 'No pudimos pasar la plata. Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Hoja onCerrar={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Pasar plata de un presupuesto a otro</h2>
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-paper-raised border border-line flex items-center justify-center" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>

      <p className="text-xs text-ink-soft mb-4">
        Si te sobró en un presupuesto, puedes pasarlo a otro que se quedó corto en vez de perderlo.
      </p>

      <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">Desde</p>
      <select
        value={origenId}
        onChange={(e) => setOrigenId(e.target.value)}
        className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm mb-3"
      >
        {presupuestos.map((p) => (
          <option key={p.id} value={p.id}>{p.categoria}</option>
        ))}
      </select>

      <p className="text-xs text-ink-soft mb-2 font-medium uppercase tracking-wide">Hacia</p>
      <select
        value={destinoId}
        onChange={(e) => setDestinoId(e.target.value)}
        className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm mb-3"
      >
        {presupuestos.map((p) => (
          <option key={p.id} value={p.id}>{p.categoria}</option>
        ))}
      </select>

      <InputMonto entero
        value={monto}
        onValor={setMonto}
        placeholder="¿Cuánto pasas? Ej. 50000"
        aria-label="Cuánto vas a pasar"
        className="w-full rounded-2xl border border-line bg-paper-raised px-4 py-3.5 text-sm outline-none focus:border-accent mb-4"
      />

      {error && <p role="alert" className="text-sm text-danger mb-3">{error}</p>}

      <button
        onClick={guardar}
        disabled={guardando}
        className="btn btn-primario btn-grande w-full"
      >
        {guardando ? 'Pasando...' : 'Pasar plata'}
      </button>
    </Hoja>
  )
}
