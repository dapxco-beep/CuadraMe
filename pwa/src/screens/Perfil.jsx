import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutGrid, UsersRound, Bell, ShieldCheck, User, Flag, Mail, Receipt, Check, ChevronDown, ChevronRight, CopyCheck, CreditCard, FileText, GraduationCap, Landmark, Link2, List, LogOut, MessageCircle, Palette, PiggyBank, RefreshCw, Repeat, Sprout, Tag, Users, Wand2, LifeBuoy } from 'lucide-react'
import { useTheme, THEMES, ACENTOS } from '../lib/ThemeContext'
import { useAuth } from '../lib/AuthContext'
import { api } from '../lib/api'
import { useDialogos } from '../lib/DialogosContext'
import SeccionPlegable from '../components/SeccionPlegable'
import SelectorPerfilUso from '../components/SelectorPerfilUso'
import LineaVersion from '../components/LineaVersion'
import SeccionSeguridad from '../components/SeccionSeguridad'
import SeccionPrivacidad from '../components/SeccionPrivacidad'
import AsistentePrimerUso from '../components/AsistentePrimerUso'
import { esIphoneSinInstalar } from '../lib/primerUso'
import RecorridoEntrada from '../components/RecorridoEntrada'
import ClaveAtajo from '../components/ClaveAtajo'
import PuntoDePartida from '../components/PuntoDePartida'
import SelectorPais from '../components/SelectorPais'
import { useClaveAtajo } from '../lib/useClaveAtajo'
import Cuadri from '../brand/Cuadri'
import { useMostrarCuadri } from '../lib/cuadri'
import { useModoMenu } from '../lib/modoSimple'
import { Boton } from '../components/ui'
import { errorNombre, limpiarNombre, useNombre } from '../lib/nombre'
import { guardarLetraGrande, leerLetraGrande } from '../lib/letraGrande'
import { useModoAutomatico } from '../lib/modoAutomatico'
import { activarPush, desactivarPush, estadoPermiso, pushSoportado } from '../lib/push'

export default function Perfil() {
  const { theme, setTheme, acento, setAcento, esOscuro } = useTheme()
  const { usuario, logout } = useAuth()
  const { avisar } = useDialogos()
  const claveAtajo = useClaveAtajo()
  const modoAuto = useModoAutomatico()
  const { completo, setCompleto } = useModoMenu()
  const [verGuia, setVerGuia] = useState(false)
  const [letraGrande, setLetraGrande] = useState(leerLetraGrande)
  const [mostrarCuadri, cambiarCuadri] = useMostrarCuadri()
  const [permisoPush, setPermisoPush] = useState('default')
  const [cargandoPush, setCargandoPush] = useState(false)
  const [probandoPush, setProbandoPush] = useState(false)
  // Por qué no se pueden activar y qué hacer (antes el interruptor solo fallaba con un aviso suelto)
  const ayudaPush = esIphoneSinInstalar()
    ? 'En iPhone primero añade CuadraMe a tu pantalla de inicio (botón «Instalar» en Inicio o en Ayuda), ábrela desde ese ícono y vuelve aquí.'
    : permisoPush === 'denied'
      ? 'Bloqueaste las notificaciones. Actívalas en los ajustes del navegador o del teléfono y vuelve a intentarlo.'
      : permisoPush === 'unsupported'
        ? 'Este navegador no admite notificaciones. Prueba con Chrome en Android o con la app instalada en iPhone.'
        : ''
  const [recordatorio, setRecordatorio] = useState(false)
  const [resumenCorreo, setResumenCorreo] = useState({ activo: false, email: '', cargando: false })
  const [confianza, setConfianza] = useState(0.75)
  const [guardandoConfianza, setGuardandoConfianza] = useState(false)
  const [autoImportar, setAutoImportar] = useState(null) // null = cargando
  const [guardandoAuto, setGuardandoAuto] = useState(false)
  const [eliminandoCuenta, setEliminandoCuenta] = useState(false)
  const { nombre: nombreGuardado, sugerido, guardar: guardarNombre } = useNombre()
  const [nombreEdit, setNombreEdit] = useState(null) // null = sin tocar (muestra el guardado)
  const [errorNombrePerfil, setErrorNombrePerfil] = useState('')
  const [guardandoNombre, setGuardandoNombre] = useState(false)
  const nombreVisible = nombreEdit ?? (nombreGuardado || sugerido || '')

  async function guardarMiNombre(e) {
    e.preventDefault()
    const problema = errorNombre(nombreVisible)
    if (problema) return setErrorNombrePerfil(problema)
    setGuardandoNombre(true)
    setErrorNombrePerfil('')
    try {
      await guardarNombre(limpiarNombre(nombreVisible))
      setNombreEdit(null)
      avisar('Listo, ahora te llamamos así.')
    } catch (err) {
      setErrorNombrePerfil(err.message || 'No pudimos guardar tu nombre. Intenta de nuevo.')
    } finally {
      setGuardandoNombre(false)
    }
  }

  // Un enlace con # (p. ej. /perfil#punto-de-partida) abre el bloque plegado que lo contiene.
  useEffect(() => {
    const h = window.location.hash || ''
    const destino = h.includes('#', 1) ? h.slice(h.indexOf('#', 1) + 1) : ''
    if (!destino) return
    const el = document.getElementById(destino)
    if (el) return
    const mapa = { pais: 'perfil-cuenta', 'punto-de-partida': 'perfil-cuenta' }
    const bloque = document.querySelector('[data-seccion="' + mapa[destino] + '"] button[aria-expanded="false"]')
    bloque?.click()
  }, [])

  useEffect(() => {
    estadoPermiso().then(setPermisoPush)
    api.confianzaAutoimport().then((r) => { setConfianza(r.confianza_autoimport); setAutoImportar(!!r.activo) }).catch(() => setAutoImportar(false))
    Promise.resolve().then(() => api.recordatorioDiario()).then((r) => setRecordatorio(!!r.activo)).catch(() => {})
    Promise.resolve().then(() => api.resumenPreferencias?.())
      .then((r) => r && setResumenCorreo({ activo: !!r.correo, email: r.email || '', cargando: false }))
      .catch(() => {})
  }, [])

  async function toggleResumenCorreo() {
    const nuevo = !resumenCorreo.activo
    setResumenCorreo((r) => ({ ...r, activo: nuevo, cargando: true }))
    try {
      await api.guardarResumenPreferencias(nuevo)
      setResumenCorreo((r) => ({ ...r, cargando: false }))
    } catch (err) {
      setResumenCorreo((r) => ({ ...r, activo: !nuevo, cargando: false }))
      avisar(err.message || 'No pudimos cambiar el resumen por correo. Intenta de nuevo.')
    }
  }

  async function toggleRecordatorio() {
    const nuevo = !recordatorio
    setRecordatorio(nuevo)
    try {
      await api.actualizarRecordatorioDiario(nuevo)
      // El aviso viaja por push: si aún no hay permiso, se pide al activarlo.
      if (nuevo && permisoPush !== 'granted') {
        await activarPush()
        setPermisoPush('granted')
      }
    } catch (err) {
      if (err?.message && !/permiso|soporta/i.test(err.message)) {
        setRecordatorio(!nuevo)
      }
      avisar(err.message || 'No pudimos cambiar el recordatorio. Intenta de nuevo.')
    }
  }

  async function cambiarAutoImportar() {
    const nuevo = !autoImportar
    setAutoImportar(nuevo)
    setGuardandoAuto(true)
    try {
      await api.actualizarAutoimportarExtractos(nuevo)
    } catch {
      setAutoImportar(!nuevo) // no se pudo guardar: vuelve a como estaba
    } finally {
      setGuardandoAuto(false)
    }
  }

  async function cambiarConfianza(valor) {
    setConfianza(valor)
    setGuardandoConfianza(true)
    try {
      await api.actualizarConfianzaAutoimport(valor)
    } catch {} finally {
      setGuardandoConfianza(false)
    }
  }

  // «Probar»: manda una notificación de prueba SOLO a esta persona y dice si salió (antes no había forma de comprobarlo)
  async function probarNotificacion() {
    setProbandoPush(true)
    try {
      const r = await api.pushProbar()
      if (r?.enviados > 0) avisar('Listo: te enviamos una notificación de prueba. Debe llegar en unos segundos.', 'ok')
      else avisar('No pudimos enviarte la prueba. Apaga y vuelve a activar las notificaciones; si sigue igual, avísanos desde «Tu opinión».')
    } catch (err) {
      avisar(err?.message || 'No pudimos enviar la prueba. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setProbandoPush(false)
    }
  }

  async function toggleNotificaciones() {
    setCargandoPush(true)
    try {
      if (permisoPush === 'granted') {
        await desactivarPush()
        setPermisoPush('default')
      } else {
        await activarPush()
        setPermisoPush('granted')
      }
    } catch (err) {
      avisar(err.message || 'No pudimos activar las notificaciones. Revisa que tu navegador las permita.')
    } finally {
      setCargandoPush(false)
    }
  }

  // La confirmación (escribir ELIMINAR) ya la pidió la hoja de Privacidad: aquí solo se ejecuta.
  async function eliminarMiCuenta(palabra) {
    setEliminandoCuenta(true)
    try {
      await api.eliminarMiCuenta(palabra)
      await logout()
    } catch (err) {
      setEliminandoCuenta(false)
      avisar(err.message || 'No pudimos eliminar tu cuenta. Intenta de nuevo.')
    }
  }

  return (
    <div className="flex-1 overflow-y-auto pb-6 screen-enter">
      <header className="px-6 pantalla-top pb-2">
        <h1 className="text-2xl font-bold">Perfil</h1>
      </header>

      <section className="px-6 mt-4 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-accent flex items-center justify-center text-paper-raised text-xl font-semibold">
          {(nombreGuardado || sugerido || usuario?.nombre || usuario?.email || '?')[0]?.toUpperCase()}
        </div>
        <div className="min-w-0">
          {(nombreGuardado || usuario?.nombre) && <p className="font-semibold truncate">{nombreGuardado || usuario?.nombre}</p>}
          <p className="text-sm text-ink-soft break-all">{usuario?.email}</p>
        </div>
      </section>

      <SeccionPlegable id="perfil-cuenta" titulo="Mi cuenta" icono={User} className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      {/* Cómo te llamamos: solo el nombre; el correo de la cuenta no se edita aquí */}
      <section className="mx-6 mt-4" aria-label="Cómo te llamamos">
        <form onSubmit={guardarMiNombre} className="rounded-2xl bg-paper-raised border border-line p-4" noValidate>
          <label htmlFor="perfil-nombre" className="text-sm font-medium">Cómo te llamamos</label>
          <div className="flex gap-2 mt-2">
            <input
              id="perfil-nombre"
              value={nombreVisible}
              onChange={(e) => { setNombreEdit(e.target.value); setErrorNombrePerfil('') }}
              autoComplete="given-name"
              maxLength={80}
              aria-invalid={errorNombrePerfil ? 'true' : undefined}
              aria-describedby={errorNombrePerfil ? 'perfil-nombre-error' : undefined}
              className="flex-1 min-w-0 rounded-2xl border border-line bg-paper px-4 py-2.5 text-sm outline-none focus:border-accent"
            />
            <Boton type="submit" cargando={guardandoNombre} disabled={nombreEdit === null || nombreEdit.trim() === (nombreGuardado || '')}>
              Guardar
            </Boton>
          </div>
          {errorNombrePerfil && <p id="perfil-nombre-error" role="alert" className="text-sm text-danger mt-2">{errorNombrePerfil}</p>}
          <p className="text-xs text-ink-soft mt-2">Así te saludamos en la app, los avisos y los correos.</p>
        </form>
      </section>

      <div className="mx-6 mt-8" id="pais">
        <SelectorPais />
      </div>

        </div>
      </SeccionPlegable>

      {/* Lo más usado arriba y abierto: cómo se usa la app. Lo que casi nadie cambia va plegado. */}
      <SeccionPlegable id="perfil-uso" titulo="Cómo uso CuadraMe" icono={LayoutGrid} abiertaPorDefecto className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      <SelectorPerfilUso className="mx-6 mt-2" />

      {/* El interruptor «Mostrar todas las funciones» vive ahora en el menú «Más»; aquí queda un enlace corto para no perder la función */}
      <p className="mx-6 mt-4 text-xs text-ink-soft">
        {completo ? 'Estás viendo todas las funciones.' : 'Estás viendo lo esencial.'}{' '}
        <button type="button" onClick={() => setCompleto(!completo)} data-testid="enlace-todas-funciones" className="min-h-11 font-semibold text-accent">
          {completo ? 'Mostrar solo lo esencial' : 'Mostrar todas las funciones'}
        </button>
        .
      </p>
        </div>
      </SeccionPlegable>

      <SeccionPlegable id="perfil-preferencias" titulo="Apariencia y letra" icono={Palette} className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      <section className="mx-6 mt-8">
        <div className="flex items-center gap-2 mb-3">
          <Palette size={16} className="text-ink-soft" />
          <h2 className="text-[15px] font-semibold">Apariencia</h2>
        </div>
        <div className="grid grid-cols-2 gap-3" role="group" aria-label="Tema de color">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              aria-pressed={theme === t.id}
              className={`text-left rounded-2xl border bg-paper-raised p-2.5 ${theme === t.id ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}
            >
              <span className="block relative h-16 rounded-xl p-2 overflow-hidden" style={{ background: t.vista.fondo }} aria-hidden="true">
                <span className="block h-7 rounded-lg" style={{ background: t.vista.tarjeta, border: `1px solid ${t.vista.texto}22` }}>
                  <span className="block h-1.5 w-9 rounded ml-2 pt-0 relative top-2" style={{ background: t.vista.texto, opacity: 0.7 }} />
                  <span className="block h-1.5 w-5 rounded ml-2 relative top-3" style={{ background: t.vista.texto, opacity: 0.3 }} />
                </span>
                <span className="absolute right-3 bottom-2 w-6 h-6 rounded-full" style={{ background: t.vista.acento }} />
              </span>
              <span className="flex items-center justify-between mt-2">
                <span className="text-sm font-semibold">{t.nombre}</span>
                {theme === t.id && <Check size={16} className="text-accent shrink-0" aria-hidden="true" />}
              </span>
              <span className="block text-[11px] text-ink-soft leading-snug">{t.desc}</span>
            </button>
          ))}
        </div>

        {/* Color de acento: opcional, cambia botones y resaltados sin cambiar el tema */}
        <div className="rounded-2xl bg-paper-raised border border-line p-4 mt-3">
          <p className="text-sm font-medium">Color de acento</p>
          <p className="text-xs text-ink-soft mt-0.5">Cambia el color de botones, enlaces y resaltados. Se guarda en este celular.</p>
          <div className="flex flex-wrap items-center gap-2.5 mt-3" role="group" aria-label="Color de acento">
            <button
              type="button"
              onClick={() => setAcento('')}
              aria-pressed={!acento}
              className={`min-h-11 px-3 rounded-full border text-xs font-semibold ${!acento ? 'border-accent text-accent bg-accent-soft' : 'border-line text-ink-soft'}`}
            >
              Del tema
            </button>
            {ACENTOS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAcento(a.id)}
                aria-pressed={acento === a.id}
                aria-label={`Acento ${a.nombre}`}
                title={a.nombre}
                className={`w-11 h-11 rounded-full border-2 flex items-center justify-center ${acento === a.id ? 'border-ink' : 'border-transparent'}`}
              >
                <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: esOscuro ? a.oscuro : a.claro }}>
                  {acento === a.id && <Check size={16} className="text-white" aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>
        </div>
        {/* Cuadri, la mascota: se guarda solo en este dispositivo y viene activado */}
        <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3 mt-3">
          <Cuadri pose="feliz" size={52} siempre animar={false} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium" id="etq-mostrar-cuadri">Mostrar a Cuadri</p>
            <p className="text-xs text-ink-soft mt-0.5">La mascota de CuadraMe.</p>
          </div>
          <button
            type="button"
            onClick={() => cambiarCuadri(!mostrarCuadri)}
            role="switch"
            aria-checked={mostrarCuadri}
            aria-labelledby="etq-mostrar-cuadri"
            data-testid="switch-mostrar-cuadri"
            className="shrink-0 min-h-11 w-14 flex items-center justify-center"
          >
            <span className={`block w-12 h-7 rounded-full transition-colors relative ${mostrarCuadri ? 'bg-accent' : 'bg-line'}`}>
              <span
                className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  mostrarCuadri ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
        {/* Letra grande: sube el tamaño base de toda la app; solo en este dispositivo */}
        <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3 mt-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium" id="etq-letra-grande">Letra grande</p>
            <p className="text-sm text-ink-soft mt-0.5">Hace más grande el texto de toda la app. Se guarda en este celular.</p>
          </div>
          <button
            type="button"
            onClick={() => { const v = !letraGrande; setLetraGrande(v); guardarLetraGrande(v) }}
            role="switch"
            aria-checked={letraGrande}
            aria-labelledby="etq-letra-grande"
            data-testid="switch-letra-grande"
            className="shrink-0 min-h-11 w-14 flex items-center justify-center"
          >
            <span className={`block w-12 h-7 rounded-full transition-colors relative ${letraGrande ? 'bg-accent' : 'bg-line'}`}>
              <span
                className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  letraGrande ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      </section>

        </div>
      </SeccionPlegable>

      <SeccionPlegable id="perfil-punto" titulo="Punto de partida" icono={Flag} className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      <section className="mx-6 mt-4" id="punto-de-partida" aria-labelledby="titulo-punto-de-partida">
        <div className="flex items-center gap-2 mb-3">
          <Flag size={16} className="text-ink-soft" aria-hidden="true" />
          <h2 id="titulo-punto-de-partida" className="text-[15px] font-semibold">Punto de partida</h2>
        </div>
        <PuntoDePartida variante="perfil" />
      </section>
        </div>
      </SeccionPlegable>

      <SeccionPlegable id="perfil-seguridad" titulo="Seguridad y datos" icono={ShieldCheck} className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      <SeccionSeguridad />
      <SeccionPrivacidad onEliminarCuenta={eliminarMiCuenta} eliminando={eliminandoCuenta} />

      <section className="mx-6 mt-6">
        <h2 className="text-[15px] font-semibold mb-3">Legal</h2>
        <div className="rounded-2xl bg-paper-raised border border-line overflow-hidden divide-y divide-line">
          <Link to="/compartir" className="flex items-center gap-3 px-4 py-3.5" data-testid="dar-acceso">
            <UsersRound size={20} className="text-ink-soft shrink-0" />
            <p className="flex-1 text-sm font-medium">Dar acceso a mis cuentas (pareja o familia)</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/legal/terminos" className="flex items-center gap-3 px-4 py-3.5">
            <FileText size={20} className="text-ink-soft shrink-0" />
            <p className="flex-1 text-sm font-medium">Términos y Condiciones</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/legal/privacidad" className="flex items-center gap-3 px-4 py-3.5">
            <FileText size={20} className="text-ink-soft shrink-0" />
            <p className="flex-1 text-sm font-medium">Política de Privacidad</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/legal/autorizacion-datos" className="flex items-center gap-3 px-4 py-3.5">
            <FileText size={20} className="text-ink-soft shrink-0" />
            <p className="flex-1 text-sm font-medium">Autorización de datos</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
        </div>
      </section>

        </div>
      </SeccionPlegable>

      {/* Modo automático: un solo interruptor para todo lo que la app resuelve sola (activado por defecto) */}
      <section className="mx-6 mt-6" data-testid="modo-automatico">
        <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium" id="etq-modo-automatico">Modo automático</p>
            <p className="text-sm text-ink-soft mt-0.5">
              La app resuelve sola lo seguro y te dice qué hizo, con «Deshacer». Lo dudoso te lo pregunta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => modoAuto.cambiar(!modoAuto.activo).catch((err) => avisar(err?.message || 'No pudimos cambiar el modo automático. Intenta de nuevo.'))}
            disabled={modoAuto.activo === null}
            role="switch"
            aria-checked={modoAuto.activo === true}
            aria-labelledby="etq-modo-automatico"
            data-testid="switch-modo-automatico"
            className="shrink-0 min-h-11 w-14 flex items-center justify-center disabled:opacity-60"
          >
            <span className={`block w-12 h-7 rounded-full transition-colors relative ${modoAuto.activo ? 'bg-accent' : 'bg-line'}`}>
              <span className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${modoAuto.activo ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </span>
          </button>
        </div>
      </section>

      <SeccionPlegable id="perfil-avisos" titulo="Avisos y conexiones" icono={Bell} className="mx-6 mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="-mx-4 -mt-1">
      <section className="mx-6 mt-8">
        <div className="flex items-center gap-2 mb-3">
          <Mail size={16} className="text-ink-soft" aria-hidden="true" />
          <h2 className="text-[15px] font-semibold">Correo</h2>
        </div>
        <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm font-medium" id="etq-resumen-correo">Resumen semanal por correo</p>
            <p className="text-xs text-ink-soft mt-0.5">
              Cada domingo te escribimos a {resumenCorreo.email || 'tu correo'} con lo que gastaste, en qué se fue más la
              plata y qué pagos vienen. Puedes apagarlo cuando quieras.
            </p>
          </div>
          <button
            onClick={toggleResumenCorreo}
            disabled={resumenCorreo.cargando}
            role="switch"
            aria-checked={resumenCorreo.activo}
            aria-labelledby="etq-resumen-correo"
            data-testid="switch-resumen-correo"
            className={`shrink-0 w-12 h-7 rounded-full transition-colors relative ${resumenCorreo.activo ? 'bg-accent' : 'bg-line'}`}
          >
            <span
              className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                resumenCorreo.activo ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </section>

      {pushSoportado() && (
        <section className="mx-6 mt-8">
          <div className="flex items-center gap-2 mb-3">
            <Bell size={16} className="text-ink-soft" />
            <h2 className="text-[15px] font-semibold">Notificaciones</h2>
          </div>
          <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3">
            <div className="flex-1">
              <p className="text-sm font-medium">Notificaciones en este celular</p>
              <p className="text-xs text-ink-soft mt-0.5">
                Te avisamos cuando te acerques al límite de un presupuesto, cuando venza un pago fijo, de tus metas y con tu resumen de la semana
              </p>
            </div>
            <button
              onClick={toggleNotificaciones}
              disabled={cargandoPush}
              role="switch"
              aria-checked={permisoPush === 'granted'}
              aria-label="Notificaciones en este celular"
              className={`shrink-0 w-12 h-7 rounded-full transition-colors relative ${
                permisoPush === 'granted' ? 'bg-accent' : 'bg-ink-soft/60 ring-1 ring-ink-soft'
              } disabled:opacity-60`}
            >
              <span
                className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  permisoPush === 'granted' ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {permisoPush === 'granted' && (
            <div className="mt-2 px-1 flex items-center gap-3">
              <button
                type="button"
                onClick={probarNotificacion}
                disabled={probandoPush}
                className="btn btn-secundario btn-sm"
                data-testid="probar-notificacion"
              >
                {probandoPush ? 'Enviando…' : 'Enviarme una prueba'}
              </button>
              <span className="text-xs text-ink-soft">Para comprobar que te llegan.</span>
            </div>
          )}
          {permisoPush !== 'granted' && ayudaPush && (
            <p className="text-xs mt-2 px-1 text-ink-soft" role="note" data-testid="ayuda-push">{ayudaPush}</p>
          )}

          <div className="rounded-2xl bg-paper-raised border border-line p-4 flex items-center gap-3 mt-3">
            <div className="flex-1">
              <p className="text-sm font-medium">Recordatorio diario</p>
              <p className="text-xs text-ink-soft mt-0.5">
                A las 8 p. m. te avisamos solo si hoy no registraste nada
                {permisoPush !== 'granted' ? ' (activa primero las notificaciones de arriba)' : ''}
              </p>
            </div>
            <button
              onClick={toggleRecordatorio}
              role="switch"
              aria-checked={recordatorio}
              aria-label="Recordatorio diario"
              className={`shrink-0 w-12 h-7 rounded-full transition-colors relative ${recordatorio ? 'bg-accent' : 'bg-ink-soft/60 ring-1 ring-ink-soft'}`}
            >
              <span
                className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  recordatorio ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </section>
      )}

      {completo && (
      <section className="mx-6 mt-8">
        <div className="flex items-center gap-2 mb-3">
          <Link2 size={16} className="text-ink-soft" />
          <h2 className="text-[15px] font-semibold">Registro automático al pagar</h2>
          <span className="text-[11px] font-bold text-ink-soft bg-line px-2 py-0.5 rounded-full uppercase tracking-wide">
            Avanzado
          </span>
        </div>
        <div className="rounded-2xl bg-paper-raised border border-line p-4">
          <p className="text-xs text-ink-soft mb-3">
            Anota tus pagos solo, con el celular: con Atajos del iPhone, Tasker en Android o con Siri.
            Hay que configurarlo una vez. Si registras desde la app, no lo necesitas.
          </p>
          <ClaveAtajo {...claveAtajo} />
          <Link
            to="/conectar-dispositivo"
            className="flex items-center justify-center gap-1.5 mt-3 text-sm text-accent font-semibold"
          >
            Ver guía paso a paso (iPhone/Android) <ChevronRight size={16} />
          </Link>
        </div>
      </section>
      )}

      {/* Guías: dos enlaces discretos (antes eran tarjetas grandes que repetían lo de Inicio) */}
      <section className="mx-6 mt-6" aria-label="Guías">
        <button
          type="button"
          onClick={() => setVerGuia((v) => !v)}
          aria-expanded={verGuia}
          data-testid="ver-guia-primeros-pasos"
          className="min-h-11 flex items-center gap-1.5 text-sm font-semibold text-accent"
        >
          Ver la guía de primeros pasos
          <ChevronDown size={16} className={verGuia ? 'rotate-180' : ''} aria-hidden="true" />
        </button>
        {verGuia && <AsistentePrimerUso variante="perfil" />}
        <RecorridoEntrada />
      </section>

        </div>
      </SeccionPlegable>

      <section className="mx-6 mt-6">
        <Link to="/ayuda" className="flex items-center gap-3 rounded-2xl bg-paper-raised border border-line px-4 py-3.5">
          <LifeBuoy size={20} className="text-accent shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium">Ayuda y preguntas frecuentes</p>
            <p className="text-xs text-ink-soft mt-0.5">Extractos, clave del PDF, Gmail, borrar tus datos…</p>
          </div>
          <ChevronRight size={16} className="text-ink-soft" />
        </Link>
        <Link to="/opinion?desde=/perfil" className="mt-2 flex items-center gap-3 rounded-2xl bg-paper-raised border border-line px-4 py-3.5">
          <MessageCircle size={20} className="text-accent shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium">Tu opinión cuenta</p>
            <p className="text-xs text-ink-soft mt-0.5">Una idea, una duda o algo que no funcionó.</p>
          </div>
          <ChevronRight size={16} className="text-ink-soft" />
        </Link>
      </section>

      <GrupoPerfil id="pantallas" titulo="Atajos a tus pantallas" apoyo="Cuentas, planeación y herramientas" icono={List}>
      <section className="mx-6 mt-6">
        <h2 className="text-[15px] font-semibold mb-3">Tus cuentas</h2>
        <div className="rounded-2xl bg-paper-raised border border-line overflow-hidden divide-y divide-line">
          <Link to="/cuentas" className="flex items-center gap-3 px-4 py-3.5">
            <Landmark size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Ver y editar mis cuentas</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/movimientos" className="flex items-center gap-3 px-4 py-3.5">
            <List size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Todos mis movimientos</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/buscar-duplicados" className="flex items-center gap-3 px-4 py-3.5">
            <CopyCheck size={20} className="text-accent shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Buscar movimientos repetidos</p>
              <p className="text-xs text-ink-soft mt-0.5">Si un gasto quedó anotado dos veces, lo juntamos</p>
            </div>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/compartir" className="flex items-center gap-3 px-4 py-3.5">
            <Users size={20} className="text-accent shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Compartir con mi pareja o familia</p>
              <p className="text-xs text-ink-soft mt-0.5">Elige qué cuentas ven y qué pueden hacer</p>
            </div>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
        </div>
      </section>

      <section className="mx-6 mt-6">
        <h2 className="text-[15px] font-semibold mb-3">Traer tus movimientos</h2>
        <div className="rounded-2xl bg-paper-raised border border-line overflow-hidden divide-y divide-line">
          <Link to="/sincronizacion" className="flex items-center gap-3 px-4 py-3.5">
            <RefreshCw size={20} className="text-accent shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Traer extractos</p>
              <p className="text-xs text-ink-soft mt-0.5">El extracto de tu banco, en PDF o Excel</p>
            </div>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/movimientos-correo" className="flex items-center gap-3 px-4 py-3.5">
            <RefreshCw size={20} className="text-accent shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Movimientos del correo</p>
              <p className="text-xs text-ink-soft mt-0.5">Los avisos de compras y transferencias que tu banco te manda</p>
            </div>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
        </div>

        <div className="rounded-2xl bg-paper-raised border border-line p-4 mt-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium" id="etq-autoimportar">Anotar solo lo que reconozco con seguridad</p>
              <p className="text-xs text-ink-soft mt-0.5">Al leer un extracto, lo que tengo claro lo anoto sin preguntarte. Lo puedes deshacer.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!autoImportar}
              aria-labelledby="etq-autoimportar"
              data-testid="switch-autoimportar"
              disabled={autoImportar === null || guardandoAuto}
              onClick={cambiarAutoImportar}
              className="shrink-0 min-h-11 w-14 flex items-center justify-center disabled:opacity-60"
            >
              <span className={`block w-12 h-7 rounded-full transition-colors relative ${autoImportar ? 'bg-accent' : 'bg-line'}`}>
                <span className={`absolute top-0.5 left-0 w-6 h-6 rounded-full bg-white shadow transition-transform ${autoImportar ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </span>
            </button>
          </div>
          {autoImportar && (
          <div className="mt-3 pt-3 border-t border-line">
          <p className="text-sm font-medium" id="etq-confianza">¿Qué tan seguro debo estar?</p>
          <p className="text-xs text-ink-soft mt-0.5 mb-3">
            Si prefieres que te pregunte más, sube el porcentaje.
          </p>
          <input
            type="range"
            min="0.5"
            max="0.95"
            step="0.05"
            value={confianza}
            onChange={(e) => cambiarConfianza(Number(e.target.value))}
            aria-labelledby="etq-confianza"
            aria-valuetext={`${Math.round(confianza * 100)} por ciento`}
            className="w-full accent-accent"
          />
          <div className="flex items-center justify-between text-xs text-ink-soft mt-1">
            <span>Pregunto menos</span>
            <span className="font-semibold text-ink">{Math.round(confianza * 100)}%{guardandoConfianza ? ' · guardando...' : ''}</span>
            <span>Pregunto más</span>
          </div>
          </div>
          )}
        </div>
      </section>

      {completo && (
      <section className="mx-6 mt-6">
        <h2 className="text-[15px] font-semibold mb-3">Planeación</h2>
        <div className="rounded-2xl bg-paper-raised border border-line overflow-hidden divide-y divide-line">
          <Link to="/metas" className="flex items-center gap-3 px-4 py-3.5">
            <PiggyBank size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Metas de ahorro</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/recurrentes" className="flex items-center gap-3 px-4 py-3.5">
            <Repeat size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Pagos fijos</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/deudas" className="flex items-center gap-3 px-4 py-3.5">
            <CreditCard size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Deudas</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/patrimonio" className="flex items-center gap-3 px-4 py-3.5">
            <Landmark size={20} className="text-accent shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Lo que tienes y lo que debes</p>
              <p className="text-xs text-ink-soft mt-0.5">Tu patrimonio: todo lo que tienes menos lo que debes</p>
            </div>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/inversiones" className="flex items-center gap-3 px-4 py-3.5">
            <Sprout size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Inversiones</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/reglas-categoria" className="flex items-center gap-3 px-4 py-3.5">
            <Wand2 size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Reglas automáticas</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/entrenar-categorias" className="flex items-center gap-3 px-4 py-3.5">
            <GraduationCap size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Enseñar categorías</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/categorias" className="flex items-center gap-3 px-4 py-3.5">
            <Tag size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Categorías</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
        </div>
      </section>
      )}

      {completo && (
      <section className="mx-6 mt-6">
        <h2 className="text-[15px] font-semibold mb-3">Más herramientas</h2>
        <div className="rounded-2xl bg-paper-raised border border-line overflow-hidden divide-y divide-line">
          <Link to="/impuestos" className="flex items-center gap-3 px-4 py-3.5">
            <Receipt size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Impuestos: 4x1000 y declaración de renta</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/cierre-mes" className="flex items-center gap-3 px-4 py-3.5">
            <FileText size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Cierre de mes</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
          <Link to="/ahorcado" className="flex items-center gap-3 px-4 py-3.5">
            <Sprout size={20} className="text-accent shrink-0" />
            <p className="flex-1 text-sm font-medium">Cómo está Cuadri</p>
            <ChevronRight size={16} className="text-ink-soft" />
          </Link>
        </div>
      </section>
      )}

      </GrupoPerfil>

      <section className="mx-6 mt-6">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 rounded-2xl bg-paper-raised border border-line px-4 py-3.5 text-danger font-medium text-sm"
        >
          <LogOut size={20} /> Cerrar sesión
        </button>
      </section>

      <footer className="flex flex-col items-center gap-1.5 mt-8 mb-2">
        <img src="/icons/icon-192.png" alt="CuadraMe" className="w-8 h-8 rounded-xl" />
        <p className="text-[11px] text-ink-soft">CuadraMe · Hecho por DAPX</p>
        <LineaVersion />
      </footer>
    </div>
  )
}

// Grupo plegable del Perfil: el contenido siempre está en la página (los enlaces con # siguen
// funcionando: si el # apunta adentro, el grupo se abre solo). Cerrado por defecto: el Perfil
// deja de ser una pared de ajustes.
function GrupoPerfil({ id, titulo, apoyo, icono: Ic, children }) {
  const ref = useRef(null)
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    const h = window.location.hash || ''
    const destino = h.includes('#', 1) ? h.slice(h.indexOf('#', 1) + 1) : ''
    if (destino && ref.current?.querySelector('#' + CSS.escape(destino))) setAbierto(true)
  }, [])
  return (
    <details ref={ref} open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)} className="grupo-perfil mx-6 mt-6" data-grupo={id}>
      <summary className="flex items-center gap-3 px-4 min-h-[56px] cursor-pointer list-none rounded-2xl bg-paper-raised border border-line">
        <Ic size={20} className="text-accent shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold">{titulo}</span>
          <span className="block text-xs text-ink-soft">{apoyo}</span>
        </span>
        <ChevronDown size={16} className="text-ink-soft shrink-0 grupo-perfil-flecha" aria-hidden="true" />
      </summary>
      <div className="pb-2 -mt-3">{children}</div>
    </details>
  )
}

