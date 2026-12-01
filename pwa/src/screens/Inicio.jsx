import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight, Bot, ChevronDown, ChevronRight, CreditCard, Gift, HeartPulse, Landmark, LayoutGrid, LineChart, PieChart,
  PiggyBank, Plus, RefreshCw, Repeat, Search, Sparkles, Users, Wallet, X,
} from 'lucide-react'
import { IlustracionVacia, Isotipo, Monto, SelloCuadre } from '../brand/Marca'
import { api } from '../lib/api'
import { fechaHoraMovimiento, fechaDeMovimiento } from '../lib/fechaMovimiento'
import { visto } from '../lib/ultimoVisto'
import { useBloqueo } from '../lib/BloqueoContext'
import BotonOjo from '../components/BotonOjo'
import TarjetaSalud from '../components/TarjetaSalud'
import { useAuth } from '../lib/AuthContext'
import { useCategorias } from '../lib/CategoriasContext'
import MazoCuentas from '../components/MazoCuentas'
import Cuadri from '../brand/Cuadri'
import SabiasQue from '../components/SabiasQue'
import { HojaMas } from '../components/MenuMas'
import { useNombreParaSaludar } from '../lib/nombre'
import AsistentePrimerUso from '../components/AsistentePrimerUso'
import SugerenciaPais from '../components/SugerenciaPais'
import { estadoPorScore, MENSAJE_POR_ESTADO } from '../lib/saludFinanciera'
import ResumenSaldo from '../components/ResumenSaldo'
import PreguntaMovimiento from '../components/PreguntaMovimiento'
import Recordatorios from '../components/Recordatorios'
import ConsejoParaTi from '../components/ConsejoParaTi'
import TarjetaTuPlata from '../components/TuPlataTrabajando'
import TarjetaCostos from '../components/TarjetaCostos'
import SeccionPlegable from '../components/SeccionPlegable'
import AvisoInstalar, { avisoInstalarVisible } from '../components/AvisoInstalar'
import GuiaInicio from '../components/GuiaInicio'
import Sparkline, { resumenTendencia } from '../components/Sparkline'
import Icono from '../components/Icono'
import { Boton } from '../components/ui'
import { Bloque, EsqueletoFila } from '../components/Esqueletos'
import { textoActualizado } from '../lib/saldos'
import InicioSimple from '../components/InicioSimple'
import InvitacionPerfil from '../components/InvitacionPerfil'
import { AccionesRapidas } from '../components/InicioExtras'
import { useModoMenu } from '../lib/modoSimple'
import { armarCamino, leerEstado } from '../lib/primerUso'
import { estadoCuadre } from '../lib/cuadre'
import { useJalarParaRefrescar } from '../lib/jalarRefrescar'
import { avisoVisible, guardarOcultos, leerOcultos } from '../lib/avisoCuadre'
import { contextoDeCuentas } from '../lib/contabilidad'
import { cuentasEnNegativo, fechaHace, gastosDeLaSemana, siguientePasoInicio } from '../lib/inicioSimple'
import { AvisoNegativo, AvisosPrioridad, NoCargo } from '../components/InicioExtras'
import { resumenCarriles } from '../lib/carriles'
import ExtractosAMedias from '../components/ExtractosAMedias'
import { extractosAMedias } from '../lib/retomar'
import { nombreDe } from '../lib/tituloMovimiento'
import AvisoSalud from '../components/AvisoSalud'
import AvisoAutoarreglo from '../components/AvisoAutoarreglo'
import AccesoCuadre from '../components/AccesoCuadre'

const DIAS_CUENTA_NUEVA = 14

// Patrimonio y el resto de pantallas viven en «Más»; aquí quedan a un toque los más usados.
// Fila de enlace dentro de una sección: ícono + título + apoyo + flecha
function FilaEnlace({ to, state, icono, titulo, apoyo, testId }) {
  return (
    <Link to={to} state={state} data-testid={testId} className="flex items-start gap-3 py-3 min-h-[56px]">
      <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
        <Icono icono={icono} tam="md" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block t-cuerpo font-semibold">{titulo}</span>
        {apoyo && <span className="block t-apoyo">{apoyo}</span>}
      </span>
      <Icono icono={ChevronRight} tam="sm" className="text-ink-soft" />
    </Link>
  )
}

// Esqueleto con la misma estructura que el Inicio real (héroe + acciones + lista de secciones)
// para que al llegar los datos no se mueva nada.
function EsqueletoInicio() {
  return (
    <div className="flex-1 overflow-y-auto pb-6 screen-enter pantalla-ancha" role="status" aria-busy="true" aria-label="Cargando tu inicio">
      <div aria-hidden="true" className="px-6 pantalla-top pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Bloque className="w-[30px] h-[30px]" />
          <Bloque className="h-5 w-32" />
        </div>
        <Bloque className="w-10 h-10 rounded-full!" />
      </div>
      <div aria-hidden="true" className="dos-col">
        <div className="col">
          <div className="mx-6 mt-3">
            <Bloque className="w-full" style={{ height: 216, borderRadius: '18px 30px 18px 18px' }} />
          </div>
          <div className="mx-6 mt-3 grid grid-cols-2 gap-3">
            <Bloque className="h-11 rounded-full!" />
            <Bloque className="h-11 rounded-full!" />
          </div>
        </div>
        <div className="col">
          <div className="mx-6 mt-4 tarjeta-lista">
            {Array.from({ length: 6 }, (_, i) => (
              <EsqueletoFila key={i} className="h-14" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Recordatorios que el Inicio simple muestra arriba (el saldo negativo ya lo explica su propia tarjeta).
const TIPOS_URGENTES = ['tarjeta', 'gasto_grande']

export default function Inicio() {
  const { usuario, session } = useAuth()
  const { completo } = useModoMenu()
  const { iconoDe } = useCategorias()
  const { fmt } = useBloqueo()
  const primerNombre = useNombreParaSaludar()
  // Lo último que se vio (si fue hace poco) pinta el Inicio AL INSTANTE; mientras tanto se pide lo
  // nuevo y la pantalla se actualiza sola al llegar (ver api.leerVisto). Sin copia: esqueleto, como antes.
  const [previo] = useState(() => ({
    cuentas: visto.cuentas(),
    movimientos: visto.movimientos(4),
    reporte: visto.reporteMensual(),
    disponible: visto.disponibleHoy(),
    bolsillo: visto.enMiBolsillo(),
    resumen: visto.resumenCuentas(),
    tendencia: visto.tendencias(6),
    semana: visto.movimientosDesde(200, fechaHace(6)),
  }))
  const hayPrevio = !!(previo.cuentas && previo.movimientos && previo.reporte)
  const [cuentas, setCuentas] = useState(previo.cuentas || [])
  const [movimientos, setMovimientos] = useState(previo.movimientos || [])
  const [reporte, setReporte] = useState(previo.reporte || null)
  const [disponible, setDisponible] = useState(previo.disponible || null)
  const [bolsillo, setBolsillo] = useState(previo.bolsillo || null)
  const [resumen, setResumen] = useState(previo.resumen || null)
  const [tendencia, setTendencia] = useState(previo.tendencia?.meses ?? null)
  const [gmailConectado, setGmailConectado] = useState(true)
  const [conexionFalla, setConexionFalla] = useState(false)
  // /recordatorios y /consejos se piden UNA vez (diferidas) y se reparten por props; null = aún no llegan.
  const [recordatorios, setRecordatorios] = useState(null)
  const [consejos, setConsejos] = useState(null)
  const [tareasSync, setTareasSync] = useState(null)
  const [aMedias, setAMedias] = useState([]) // extractos con movimientos por importar
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [lupa, setLupa] = useState(false) // «Más» abierto desde la lupa, con el buscador enfocado
  const [lineaCorreo, setLineaCorreo] = useState('') // «3 movimientos por aprobar · 1 extracto por conciliar»
  const [cargando, setCargando] = useState(!hayPrevio)
  const [errorCarga, setErrorCarga] = useState('')
  const [intento, setIntento] = useState(0)
  const [verMas, setVerMas] = useState(false)
  // Cargas principales que fallaron (el saldo y el disponible): la tarjeta lo dice y deja reintentar. Las secundarias siguen en silencio.
  const [falloBolsillo, setFalloBolsillo] = useState(false)
  const [falloResumen, setFalloResumen] = useState(false)
  const [falloDisponible, setFalloDisponible] = useState(false)
  // Jalar hacia abajo estando arriba del todo vuelve a pedir los datos (con vibración corta)
  const jalar = useJalarParaRefrescar(() => new Promise((ok) => { setIntento((n) => n + 1); setTimeout(ok, 900) }))
  const [movsSemana, setMovsSemana] = useState(() => (Array.isArray(previo.semana) ? previo.semana : null))
  // Regla única: la lista se empareja con las cuentas para que los traslados no cuenten como gasto.
  const semana = useMemo(
    () => (movsSemana ? gastosDeLaSemana(movsSemana, new Date(), contextoDeCuentas(cuentas)) : null),
    [movsSemana, cuentas]
  )
  const [sinCategorizar, setSinCategorizar] = useState(0)
  // Aviso de cuadre: solo si algún mes cerrado no cuadra Y no lo ocultaste con esa misma diferencia
  const [resumenCuadre, setResumenCuadre] = useState(null)
  const [ocultosCuadre, setOcultosCuadre] = useState(leerOcultos)
  const avisoCuadre = avisoVisible(resumenCuadre, ocultosCuadre)
  function ocultarAvisoCuadre() {
    const nuevos = [...new Set([...ocultosCuadre, ...(avisoCuadre?.claves || [])])]
    setOcultosCuadre(nuevos)
    guardarOcultos(nuevos)
  }
  useEffect(() => {
    let activo = true
    // Es solo un aviso: espera a que lo principal ya esté pintado (el servidor calcula el cuadre cuenta por cuenta).
    const t = setTimeout(() => {
      Promise.resolve().then(() => api.cuadreResumen?.()).then((r) => {
        if (activo) setResumenCuadre(r || null)
      }).catch(() => {})
    }, 1200)
    return () => { activo = false; clearTimeout(t) }
  }, [])

  useEffect(() => {
    let activo = true
    const timers = []
    Promise.all([api.cuentas(), api.movimientos(4), api.reporteMensual()])
      .then(([c, m, r]) => {
        if (!activo) return
        setErrorCarga('')
        setCuentas(c)
        setMovimientos(m)
        setReporte(r)
      })
      .catch((err) => activo && setErrorCarga(err.message || 'No se pudo cargar tu información. Revisa tu conexión e intenta de nuevo.'))
      .finally(() => activo && setCargando(false))
    // Gastos de la semana (opcional: sin dato, el bloque muestra un guion)
    // Lo secundario (solo se ve en «Ver más» o es un aviso raro) espera a que lo principal ya esté pintado.
    const despues = (fn) => timers.push(setTimeout(() => activo && fn(), 1200))
    despues(() => Promise.resolve().then(() => api.movimientos(200, 0, { desde: fechaHace(6) })).then((l) => activo && Array.isArray(l) && setMovsSemana(l)).catch(() => {}))
    despues(() => Promise.resolve().then(() => api.disponibleHoy()).then((d) => activo && (setDisponible(d), setFalloDisponible(false))).catch(() => activo && setFalloDisponible(true)))
    Promise.resolve().then(() => api.enMiBolsillo()).then((b) => activo && (setBolsillo(b), setFalloBolsillo(false))).catch(() => activo && setFalloBolsillo(true))
    // Desglose del saldo (disponible / tarjetas / por moneda y tipo). Si falla, el héroe sigue con el saldo de las cuentas y avisa.
    Promise.resolve().then(() => api.resumenCuentas()).then((r) => activo && (setResumen(r), setFalloResumen(false))).catch(() => activo && setFalloResumen(true))
    // Un solo tablero (/conexiones/estado) da las dos cosas: si Gmail está conectado y si algo se rompió (semáforo rojo).
    // Si el tablero falla, no se muestra nada de eso.
    despues(() => Promise.resolve().then(() => api.conexionesEstado?.()).then((c) => {
      if (!activo) return
      setConexionFalla(!!c?.hay_falla)
      if (typeof c?.gmail?.conectado === 'boolean') setGmailConectado(c.gmail.conectado)
    }).catch(() => {}))
    // Recordatorios y consejos: una sola petición cada uno, después de lo principal.
    despues(() => Promise.resolve().then(() => api.recordatorios?.()).then((r) => activo && Array.isArray(r) && setRecordatorios(r)).catch(() => {}))
    despues(() => Promise.resolve().then(() => api.consejos?.()).then((r) => activo && r && setConsejos(r)).catch(() => {}))
    // Cuántas cosas esperan en «Traer extractos» y «Movimientos del correo» (si falla, el acceso se muestra sin número).
    despues(() => Promise.resolve().then(() => api.sincronizacionEstado?.()).then((s) => activo && (setTareasSync(s?.tareas ? s.tareas.filter((t) => !t.opcional).length : null), setLineaCorreo(resumenCarriles(s?.tareas)), setAMedias(extractosAMedias(s)), setSinCategorizar((s?.tareas || []).find((t) => t.id === 'movimientos_por_categorizar')?.cantidad || 0))).catch(() => {}))
    // Tendencia del gasto de los últimos meses para la mini gráfica (opcional: sin datos no se dibuja).
    despues(() => Promise.resolve().then(() => api.tendencias?.(6)).then((t) => activo && setTendencia(t?.meses ?? null)).catch(() => {}))
    return () => {
      activo = false
      timers.forEach(clearTimeout)
    }
  }, [intento])

  // La bandeja "por confirmar" avisa cuando confirma/edita/descarta algo: se recargan los datos.
  useEffect(() => {
    const recargar = () => setIntento((n) => n + 1)
    window.addEventListener('cuadrame:movimientos-cambio', recargar)
    return () => window.removeEventListener('cuadrame:movimientos-cambio', recargar)
  }, [])

  // Al volver a la app tras un rato en segundo plano, las cifras pueden estar viejas: se recargan (máx. 1 vez por minuto).
  useEffect(() => {
    let ultima = Date.now()
    const alVolver = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 60000) return
      ultima = Date.now()
      setIntento((n) => n + 1)
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [])

  // El total viene convertido a COP desde el backend (cuentas en USD, etc.);
  // mientras llega, se suma solo lo que ya está en pesos para no mezclar monedas.
  const saldoTotal =
    bolsillo?.saldo_total ?? cuentas.filter((c) => (c.moneda || 'COP') === 'COP').reduce((s, c) => s + c.saldo, 0)

  if (cargando) {
    return <EsqueletoInicio />
  }

  // "Cuadrar" = lo que tienes alcanza para lo que ya comprometiste este mes
  // (gastos fijos pendientes + aportes a metas). La diferencia es lo que falta.
  const estadoCu = estadoCuadre({ cuentas, bolsillo, movimientos, resumen })
  const diferencia = bolsillo ? estadoCu.diferencia : null
  // Solo «falta» pinta el isotipo roto; sin datos o parcial no se afirma ni se niega nada.
  const cuadra = estadoCu.estado === 'cuadra' ? true : estadoCu.estado === 'falta' ? false : null
  // Lo que se puede gastar por día NO cuenta las inversiones (CDT, fondos): son plata que no se toca para el día a día.
  const gastarHoy = bolsillo ? (bolsillo.disponible_liquido_por_dia ?? bolsillo.disponible_real_por_dia) : null
  const antiguo = (() => {
    const t = Date.parse(session?.user?.created_at || '')
    return Number.isFinite(t) && Date.now() - t > DIAS_CUENTA_NUEVA * 86_400_000
  })()
  // «Mira tu resumen» cuenta como hecho si ya lo abrió (se recuerda en el celular) o si la cuenta no es nueva.
  const resumenVisto = antiguo || leerEstado(usuario?.id || 'anon').resumenVisto
  // Disponible = lo que hay en cuentas de ahorro y efectivo (sin tarjetas); mientras llega, el saldo total.
  const gastarSaldo = resumen?.disponible_neto_cop ?? resumen?.disponible_cop ?? saldoTotal
  // Aclara de dónde sale la cifra grande: ahorros y efectivo, menos tarjetas; las inversiones no cuentan.
  const notaDisponible = resumen?.disponible_neto_cop === undefined ? '' : [
    'Ahorros y efectivo',
    resumen.deudas_tarjeta_cop > 0 ? `menos ${fmt(resumen.deudas_tarjeta_cop)} que debes en tarjetas` : '',
    resumen.inversiones_cop > 0 ? `No incluye tus inversiones (${fmt(resumen.inversiones_cop)})` : '',
  ].filter(Boolean).join(' · ').replace(' · No incluye', '. No incluye')
  // Mientras el camino de 3 pasos esté en pantalla, él es el «siguiente paso» (no se repite otro).
  const enCamino = armarCamino({ cuentas: cuentas.length, movimientos: movimientos.length, resumenVisto }).some((p) => !p.hecho)
  // Modo simple con datos ya cargados: el saldo va primero y los pasos del camino bajan (ver el render).
  const esperarSaldo = !completo && cuentas.length > 0 && movimientos.length > 0
  const siguienteInicio = siguientePasoInicio({ cuentas: cuentas.length, movimientos: movimientos.length, sinCategorizar })

  // Fallos de las cargas principales (solo cuentan si no hay un dato previo con el que pintar)
  const falloSaldo = !errorCarga && ((falloBolsillo && !bolsillo) || (falloResumen && !resumen))
  const reintentar = () => setIntento((n) => n + 1)
  // Avisos por orden de importancia: se ve el primero; el resto queda tras «Ver más avisos».
  const hayNegativo = !completo && gastarSaldo < 0 && cuentasEnNegativo(cuentas).length > 0
  const avisos = [
    hayNegativo && { id: 'negativo', nodo: <AvisoNegativo saldo={gastarSaldo} cuentas={cuentas} fmt={fmt} /> },
    avisoCuadre && {
      id: 'cuadre',
      nodo: (
        <div className="mx-6 mt-2 rounded-2xl bg-danger-soft border border-danger/30 flex items-stretch">
          <Link
            to="/sincronizacion"
            state={{ abrir: 'extractos' }}
            role="alert"
            data-testid="aviso-cuadre"
            className="flex-1 min-w-0 p-3 flex items-center justify-between gap-3"
          >
            <p className="text-xs text-danger">
              {avisoCuadre.n > 1 ? `${avisoCuadre.n} cuentas no cuadran con tu banco. ` : 'Una cuenta no cuadra con tu banco. '}
              {avisoCuadre.texto}
            </p>
            <span className="text-xs font-semibold text-danger shrink-0">Ver cuadre</span>
          </Link>
          <button
            type="button"
            onClick={ocultarAvisoCuadre}
            data-testid="ocultar-aviso-cuadre"
            aria-label="Ocultar este aviso hasta que cambie la diferencia"
            title="Ocultar hasta que cambie la diferencia"
            className="relative shrink-0 w-11 flex items-center justify-center text-danger/70 hover:text-danger before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ),
    },
    conexionFalla && {
      id: 'conexion',
      nodo: (
        <Link
          to="/sincronizacion"
          state={{ abrir: 'estado' }}
          role="alert"
          data-testid="aviso-conexiones"
          className="mx-6 mt-2 rounded-2xl bg-danger-soft border border-danger/30 p-3 flex items-center justify-between gap-3"
        >
          <p className="text-xs text-danger">Una de tus conexiones está fallando.</p>
          <span className="text-xs font-semibold text-danger shrink-0">Ver estado</span>
        </Link>
      ),
    },
    aMedias.length > 0 && {
      id: 'a-medias',
      nodo: (
        <ExtractosAMedias
          compacto
          lista={aMedias}
          onSeguir={(x) => navigate('/sincronizacion', { state: { abrir: 'extractos', historialId: x.historialId, cuentaId: x.cuentaId } })}
          className="mx-6 mt-3 !w-auto"
        />
      ),
    },
  ].filter(Boolean)

  const gastosMensuales = (tendencia || []).map((m) => Number(m.gastos)).filter((v) => Number.isFinite(v))
  const hayTendencia = gastosMensuales.length >= 2 && gastosMensuales.some((v) => v > 0)
  const textoTendencia = hayTendencia ? resumenTendencia(gastosMensuales, fmt) : ''

  return (
    <div ref={jalar.ref} className="flex-1 overflow-y-auto pb-6 screen-enter pantalla-ancha">
      {jalar.indicador}
      <header className="px-6 pantalla-top pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {typeof reporte?.salud?.score === 'number' ? (
            // Cuadri refleja la salud de tus finanzas: de un vistazo, y un toque lleva a «Cómo está Cuadri».
            <Link to="/ahorcado" aria-label={MENSAJE_POR_ESTADO[estadoPorScore(reporte.salud.score)]} className="shrink-0 -ml-1" data-testid="cuadri-encabezado">
              <Cuadri estado={estadoPorScore(reporte.salud.score)} size={42} animar={false} siempre />
            </Link>
          ) : (
            <Isotipo size={30} cuadra={cuadra !== false} />
          )}
          <h1 className="t-title text-lg">{primerNombre ? `Hola, ${primerNombre}` : 'Hola'}</h1>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setLupa(true)} aria-label="Buscar en el menú" aria-haspopup="dialog" data-testid="lupa-inicio" className="w-11 h-11 rounded-full flex items-center justify-center text-ink-soft">
            <Icono icono={Search} tam="md" />
          </button>
          <BotonOjo />
        </div>
      </header>
      {lupa && <HojaMas onCerrar={() => setLupa(false)} pathname={pathname} enfocarBuscador />}

      {errorCarga && (
        <div role="alert" className="mx-6 mt-2 rounded-2xl bg-danger-soft border border-danger/30 p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-danger">{errorCarga}</p>
          <button
            onClick={() => {
              setCargando(true)
              setIntento((n) => n + 1)
            }}
            className="text-xs font-semibold text-danger shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Avisos: solo el más importante a la vista; los demás tras «Ver más avisos» */}
      <AvisosPrioridad items={avisos} />

      {/* Una sola guía a la vez: mientras el camino de 3 pasos esté incompleto, es la única. Lo demás (siguiente paso,
          «¿Qué puedes hacer?», la lista de mejoras y el recorrido de 1 minuto) vive en Inicio solo cuando no hay camino, o en Perfil y Ayuda. */}
      <SugerenciaPais />
      <GuiaInicio />
      {/* «Instalar» y «¿Cómo quieres usar CuadraMe?» no son lo primero que alguien viene a ver: en el modo simple van después del saldo y los accesos */}
      {completo && <AvisoInstalar className="mx-6 mt-3" />}
      {!esperarSaldo && <AsistentePrimerUso variante="inicio" soloCamino camino={{ cuentas: cuentas.length, movimientos: movimientos.length, resumenVisto }} />}

      {/* Modo simple: tres bloques y un «Ver más»; con «Mostrar todas las funciones», todo a la vista */}
      {!completo && (
        <>
          <InicioSimple
            despuesDelSaldo={(
              <>
                <AvisoInstalar className="mx-6 mt-3" />
                {/* Una tarjeta de arranque a la vez: «¿Cómo quieres usar…?» espera a que se instale o se cierre el aviso de instalar */}
                {movimientos.length >= 3 && !avisoInstalarVisible() && <InvitacionPerfil className="mx-6 mt-3" />}
              </>
            )}
            saldo={gastarSaldo}
            notaSaldo={notaDisponible}
            gastosSemana={semana}
            recientes={movimientos.slice(0, 3)}
            siguiente={enCamino ? null : siguienteInicio}
            enCamino={enCamino}
            fmt={fmt}
            iconoDe={iconoDe}
            cuadra={cuadra !== false}
            cuentas={cuentas}
            reporte={reporte}
            porDia={gastarHoy}
            falloSaldo={falloSaldo}
            onReintentar={reintentar}
            mas={verMas}
            conAviso={false}
            gmailConectado={gmailConectado}
            consejos={consejos}
          />
          {/* Lo urgente (pago de tarjeta cerca, gasto fuera de lo normal): si no hay otro aviso, uno solo a la vista; si lo hay, va dentro de «Ver más» */}
          {avisos.length === 0 && <Recordatorios soloTipos={TIPOS_URGENTES} max={1} datos={recordatorios} />}
          <div className="mx-6 mt-3">
            <button
              type="button"
              aria-expanded={verMas}
              onClick={() => setVerMas((v) => !v)}
              className="min-h-11 w-full flex items-center justify-center gap-1 text-sm font-semibold text-accent"
            >
              {verMas ? 'Ver menos' : 'Ver más'}
              <Icono icono={ChevronDown} tam="sm" className={verMas ? 'rotate-180' : ''} />
            </button>
            {movimientos.length > 0 && (
              <Link to="/informes?tab=panorama" data-testid="ver-evolucion" className="min-h-11 flex items-center justify-center gap-1.5 text-sm font-semibold text-accent">
                <Icono icono={LineChart} tam="sm" />
                Ver mi evolución
              </Link>
            )}
          </div>
          {verMas && avisos.length > 0 && <Recordatorios soloTipos={TIPOS_URGENTES} max={2} datos={recordatorios} />}
          {esperarSaldo && <AsistentePrimerUso variante="inicio" soloCamino camino={{ cuentas: cuentas.length, movimientos: movimientos.length, resumenVisto }} />}
        </>
      )}

      {/* ≥1024 px: dos columnas (lo principal | el resto plegado). En teléfono los wrappers
          no existen visualmente y el orden es: héroe, dos acciones, secciones. */}
      {(completo || verMas) && (
      <div className="dos-col">
        <div className="col">
          {/* BLOQUE 1 — protagonista: cuánto puedes gastar hoy + estado de cuadre + saldo total */}
          <section
            className="mx-6 mt-3 hero-marca card-marca relative overflow-hidden p-5 min-h-[216px] stagger-item"
            style={{ '--stagger-i': 0 }}
            aria-label="Cuánto puedes gastar hoy"
          >
            <Isotipo mono cuadra={cuadra !== false} size={150} className="absolute -right-6 -bottom-8 opacity-[0.1]" />
            <div className="relative">
              <p className="t-kicker">{gastarHoy !== null ? 'Puedes gastar hoy' : 'Saldo actual'}</p>
              <p className="text-[44px] t-display mt-2.5">
                <Monto texto={fmt(gastarHoy !== null ? gastarHoy : saldoTotal)} />
              </p>
              {gastarHoy !== null && <p className="text-xs mt-1.5 opacity-90">Sin quedar mal el resto del mes</p>}
              {falloSaldo && <NoCargo onReintentar={reintentar} enOscuro className="mt-2" />}

              {bolsillo && estadoCu.estado !== 'sin_datos' && (
                <div className="mt-4 flex items-start gap-3" data-estado-cuadre={estadoCu.estado}>
                  {estadoCu.estado === 'cuadra' ? (
                    <SelloCuadre size={26} />
                  ) : (
                    <span className="shrink-0 mt-0.5">
                      <Isotipo mono cuadra={false} size={26} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug">
                      {estadoCu.estado === 'cuadra' && 'Tus cuentas cuadran'}
                      {estadoCu.estado === 'falta' && `Te faltan ${fmt(-diferencia)} por cuadrar`}
                      {estadoCu.estado === 'parcial' && 'Aún no podemos decirte si cuadran'}
                    </p>
                    <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                      {estadoCu.estado === 'cuadra' &&
                        `Tras gastos fijos y metas de este mes te sobran ${fmt(diferencia)}.`}
                      {estadoCu.estado === 'falta' &&
                        'Tus gastos fijos y metas de este mes superan lo que tienes en cuentas.'}
                      {estadoCu.estado === 'parcial' &&
                        'Hay cuentas en $0 sin movimientos. Pon su saldo real o trae sus movimientos para ver el cuadre completo.'}
                    </p>
                  </div>
                </div>
              )}

              {resumen && !resumen.hay_movimientos && (
                <p className="mt-3 rounded-2xl bg-black/20 px-3.5 py-3 text-xs leading-relaxed" data-testid="guia-saldo">
                  <b>¿Qué es el saldo?</b> Es la plata que tienes hoy en tus cuentas: la que ya pusiste al crearlas más
                  lo que registres. Si no coincide con lo que ves en tu banco, entra a «Cuentas» y toca «Ajustar saldo».
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-white/20 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] opacity-90">
                    Saldo total · {cuentas.length} {cuentas.length === 1 ? 'cuenta' : 'cuentas'}
                  </p>
                  <p className="text-lg font-bold t-cifra mt-0.5">{fmt(saldoTotal)}</p>
                  {resumen && <p className="text-[11px] opacity-90 mt-0.5">{textoActualizado(resumen.ultimo_movimiento)}</p>}
                </div>
                {hayTendencia && (
                  <figure className="m-0 shrink-0 text-right" data-testid="tendencia-gasto">
                    <Sparkline valores={gastosMensuales} resumen={textoTendencia} className="ml-auto" />
                    <figcaption className="text-[11px] opacity-90 mt-0.5">Tu gasto mensual</figcaption>
                  </figure>
                )}
              </div>
            </div>
            {hayTendencia && <p className="sr-only">{textoTendencia}</p>}
          </section>

          {/* BLOQUE 2 — las dos acciones principales */}
          <div className="mx-6 mt-3 grid grid-cols-2 gap-2.5 stagger-item" style={{ '--stagger-i': 1 }}>
            <Boton to="/agregar" icono={Plus} className="btn-compacto">
              Agregar movimiento
            </Boton>
            <Boton to="/sincronizacion" variante="secundario" icono={RefreshCw} className="btn-compacto" data-testid="acceso-sincronizacion">
              Traer extractos
              {tareasSync > 0 && (
                <span className="ml-0.5 min-w-5 h-5 px-1.5 rounded-full bg-accent text-paper-raised text-[11px] font-bold flex items-center justify-center t-cifra">
                  <span className="sr-only">{tareasSync} por resolver</span>
                  <span aria-hidden="true">{tareasSync}</span>
                </span>
              )}
            </Boton>
          </div>

          <AvisoAutoarreglo className="mt-2" />
          <AccesoCuadre className="mt-2" />
          <AvisoSalud className="mx-6 mt-2" />

          {lineaCorreo && (
            <p className="mx-6 mt-2 text-xs text-ink-soft" data-testid="linea-correo">{lineaCorreo}</p>
          )}

          {/* Pregunta rápida si hoy no hay movimientos (sale tras la bandeja de «por confirmar») */}
          <PreguntaMovimiento ultimaFecha={movimientos[0]?.fecha} />

          {/* Recordatorios útiles: pago de tarjeta, presupuesto al 80 % y extractos por revisar (descartables) */}
          <Recordatorios omitirExtractos={tareasSync > 0} omitirTipos={completo ? [] : TIPOS_URGENTES} datos={recordatorios} />
          {completo && <ConsejoParaTi datos={consejos} />}
          <TarjetaTuPlata />
          <TarjetaCostos />
        </div>

        <div className="col">
          {/* BLOQUE 3 — todo lo demás, plegado y ordenado por importancia (cada sección recuerda su estado) */}
          <div className="mx-6 mt-4 tarjeta-lista stagger-item" style={{ '--stagger-i': 2 }}>
            <SeccionPlegable
              id="cuentas"
              titulo="Cuentas"
              icono={Wallet}
              resumen={`${cuentas.length} ${cuentas.length === 1 ? 'cuenta' : 'cuentas'}`}
            >
              <MazoCuentas cuentas={cuentas} ultimos={resumen?.ultimo_por_cuenta} />
              <ResumenSaldo resumen={resumen} bolsillo={bolsillo} className="mt-3" />
              <div className="mt-3 flex gap-2">
                <Boton to="/cuentas" variante="secundario" tam="sm" className="flex-1">
                  Ajustar saldo
                </Boton>
                <Boton to="/sincronizacion" state={{ abrir: 'subir' }} variante="secundario" tam="sm" className="flex-1">
                  Comparar con mi banco
                </Boton>
              </div>
            </SeccionPlegable>

            <SeccionPlegable
              id="movimientos"
              abiertaPorDefecto={movimientos.length === 0} // sin movimientos, la invitación a registrar el primero va a la vista
              titulo="Movimientos recientes"
              icono={ArrowLeftRight}
              resumen={movimientos.length ? '' : 'Sin movimientos'}
            >
              {movimientos.length === 0 ? (
                <div className="py-4 text-center">
                  <IlustracionVacia icono={ArrowLeftRight} size={92} />
                  <p className="t-cuerpo font-semibold mt-3">Aún no tienes movimientos registrados</p>
                  <p className="t-apoyo mt-1">Registra el primero con el botón + y empieza a cuadrar.</p>
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {movimientos.map((m) => (
                    <Link key={m.id} to={`/movimientos/${m.id}`} className="flex items-start gap-3 py-3 min-h-[56px]">
                      <span className="w-10 h-10 rounded-full bg-accent-soft flex items-center justify-center text-lg shrink-0 text-accent" aria-hidden="true">
                        {m.tipo === 'transfer' ? <Icono icono={ArrowLeftRight} tam="md" /> : iconoDe(m.categoria)}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="t-cuerpo font-medium break-words line-clamp-4">{nombreDe(m)}</p>
                        <p className="t-apoyo break-words">{[fechaHoraMovimiento(fechaDeMovimiento(m)), cuentas.find((c) => c.id === m.cuenta_id)?.nombre, m.categoria].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className={`t-cuerpo font-semibold t-cifra shrink-0 whitespace-nowrap ${m.tipo === 'income' ? 'text-accent' : 'text-ink'}`}>
                        {m.tipo === 'income' ? '+' : m.tipo === 'expense' ? '-' : ''}
                        {fmt(m.monto)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              <Link to="/movimientos" className="mt-2 flex items-center justify-center gap-1 text-sm text-accent font-semibold py-2">
                Ver todo <Icono icono={ChevronRight} tam="sm" />
              </Link>
            </SeccionPlegable>

            <SeccionPlegable
              id="presupuesto"
              titulo="Presupuesto"
              icono={PieChart}
              resumen={bolsillo ? `Libre ${fmt(bolsillo.disponible_real)}` : ''}
            >
              {bolsillo && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between t-apoyo">
                    <span>Saldo actual en tus cuentas</span>
                    <span className="font-medium text-ink t-cifra">{fmt(bolsillo.saldo_total)}</span>
                  </div>
                  <div className="flex items-center justify-between t-apoyo">
                    <span>− Gastos fijos que faltan este mes</span>
                    <span className="font-medium text-ink t-cifra">{fmt(bolsillo.recurrentes_pendientes_mes)}</span>
                  </div>
                  <div className="flex items-center justify-between t-apoyo">
                    <span>− Lo que aparto para tus metas</span>
                    <span className="font-medium text-ink t-cifra">{fmt(bolsillo.aportes_comprometidos_mes)}</span>
                  </div>
                  <div className="flex items-center justify-between t-cuerpo pt-1.5 border-t border-line">
                    <span className="font-semibold">= Disponible real este mes</span>
                    <span className={`font-bold t-cifra ${bolsillo.disponible_real < 0 ? 'text-danger' : 'text-ink'}`}>
                      {fmt(bolsillo.disponible_real)}
                    </span>
                  </div>
                </div>
              )}
              {falloDisponible && !disponible && <NoCargo onReintentar={reintentar} className="mt-3 pt-3 border-t border-line" />}
              {disponible && disponible.categorias?.length > 0 && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="t-apoyo">Además, dentro de tus presupuestos por categoría te quedan</p>
                  <p className={`text-xl font-bold mt-0.5 t-cifra ${disponible.disponible_total_hoy < 0 ? 'text-danger' : 'text-ink'}`}>
                    {fmt(disponible.disponible_total_hoy)}/día
                  </p>
                  <p className="t-apoyo mt-1">
                    {fmt(disponible.disponible_total_mes)} disponibles para los {disponible.dias_restantes_mes} días restantes del mes — un límite aparte, más estricto que el número de arriba
                  </p>
                </div>
              )}
              {reporte && reporte.top_categorias.length > 0 && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="t-h2 mb-1">Donde más se va tu plata</p>
                  <div className="divide-y divide-line">
                    {reporte.top_categorias.slice(0, 3).map((c) => (
                      <div key={c.categoria} className="flex items-center gap-3 py-2.5">
                        <span className="w-9 h-9 rounded-xl shrink-0 bg-accent-soft flex items-center justify-center text-lg" aria-hidden="true">
                          {iconoDe(c.categoria)}
                        </span>
                        <p className="flex-1 t-cuerpo font-medium">{c.categoria}</p>
                        <p className="t-cuerpo font-semibold t-cifra">{fmt(c.monto)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between">
                <Link to="/presupuesto" className="text-sm text-accent font-semibold flex items-center py-2">
                  Ver presupuesto <Icono icono={ChevronRight} tam="sm" />
                </Link>
                <Link to="/informe" className="text-sm text-accent font-semibold flex items-center py-2">
                  Ver informe <Icono icono={ChevronRight} tam="sm" />
                </Link>
              </div>
            </SeccionPlegable>

            <SeccionPlegable
              id="salud"
              titulo="Salud financiera"
              icono={HeartPulse}
              resumen={reporte ? `${reporte.salud.score}/100` : ''}
            >
              {reporte && (
                <Link to="/ahorcado" className="flex items-center gap-4 py-2">
                  <div className="shrink-0">
                    <Cuadri estado={estadoPorScore(reporte.salud.score)} size={64} animar={false} siempre />
                  </div>
                  <div className="flex-1">
                    <p className="t-cuerpo font-semibold">{reporte.salud.score >= 70 ? 'Vas muy bien este mes' : 'Hay espacio para mejorar'}</p>
                    <p className="t-apoyo mt-0.5">{reporte.salud.tips[0]}</p>
                  </div>
                  <Icono icono={ChevronRight} tam="sm" className="text-ink-soft" />
                </Link>
              )}
              {/* Puntaje de salud financiera (0-100) con desglose y consejos */}
              <TarjetaSalud embebida />
            </SeccionPlegable>

            <SeccionPlegable id="accesos" titulo="Accesos" icono={LayoutGrid}>
              {/* Los mismos accesos que el Inicio simple, personalizables: un solo lugar en vez de dos listas distintas */}
              <AccionesRapidas margen="mt-2" />
              <div className="divide-y divide-line mt-2">
                <FilaEnlace to="/informe" icono={PieChart} titulo="En qué gasto mi plata" apoyo="Ingresos contra gastos, por categoría y comercio" />
                <FilaEnlace to="/informes?tab=panorama" icono={LineChart} titulo="Mi evolución" apoyo="Cómo cambian tus ingresos, gastos y ahorro mes a mes" testId="ver-evolucion-completo" />
                <FilaEnlace to="/asistente" icono={Bot} titulo="Pregúntale a CuadraMe AI" apoyo="«¿Puedo comprar un celular?» · «Gasté 18.000 en almuerzo»" />
                <FilaEnlace to="/resumen" icono={Gift} titulo="Tu resumen del mes" apoyo="Míralo en diapositivas y compártelo" />
              </div>
            </SeccionPlegable>

{/* Una función por descubrir (reemplaza a «Recomendaciones») */}
            <SabiasQue cuentasCount={cuentas.length} gmailConectado={gmailConectado} />
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
