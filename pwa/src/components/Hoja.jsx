import { createPortal } from 'react-dom'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { DUR_MS } from '../lib/tokens'

// Hoja inferior / modal único de la app (antes había 20+ copias de
// `fixed inset-0 ... items-end`). Qué resuelve:
//  - Atrás del teléfono o del navegador CIERRA la hoja en vez de sacar al usuario
//    de la pantalla: al abrir se agrega una entrada al historial (con un marcador)
//    y al recibir popstate la hoja se cierra.
//  - Escape cierra; tocar fuera cierra; el foco queda atrapado dentro mientras
//    está abierta y vuelve al botón que la abrió al cerrar.
//  - Animación de entrada y de salida; en pantallas >= 768 px es un modal centrado.
//
// Uso (montada de forma condicional, lo más común):
//   {abrir && (
//     <Hoja onCerrar={() => setAbrir(false)} titulo="Nueva meta">
//       {({ cerrar }) => (...)}   // `cerrar` anima la salida y luego llama a onCerrar
//     </Hoja>
//   )}
// o controlada con `abierta` (la salida se anima y los hijos se conservan mientras tanto).

export const DURACION_SALIDA = DUR_MS.normal // ms; = --dur-normal, la de las animaciones .hoja-saliendo de index.css

// Cierre iniciado por el PADRE (p. ej. una X que hace setAbierta(false), o guardar): React
// desmonta la hoja de golpe y no hay forma de animar algo que ya no existe. Solución: al
// desmontarse sin haber hecho su salida, se deja en el body una copia "fantasma" del DOM
// (inerte, oculta a lectores de pantalla) que reproduce la animación de salida y se retira.
// Así X, guardar, atrás y tocar fuera se ven igual, sin tocar a cada pantalla que usa Hoja.
function fantasmaDeSalida(fondo) {
  if (!fondo || !fondo.isConnected || fondo.classList.contains('hoja-saliendo')) return
  // En pruebas la copia duplicaría textos y etiquetas y rompería las consultas de las demás
  // pruebas; solo se activa cuando una prueba lo pide (globalThis.__hojaFantasma = true).
  if (import.meta.env?.MODE === 'test' && !globalThis.__hojaFantasma) return
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const copia = fondo.cloneNode(true)
  copia.classList.add('hoja-saliendo', 'hoja-fantasma')
  copia.setAttribute('aria-hidden', 'true')
  copia.setAttribute('inert', '')
  copia.removeAttribute('data-testid')
  copia.querySelectorAll('[data-testid],[id]').forEach((el) => {
    el.removeAttribute('data-testid')
    el.removeAttribute('id')
  })
  document.body.appendChild(copia)
  setTimeout(() => copia.remove(), DURACION_SALIDA + 40)
}

const FOCUSABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

// Hojas abiertas, de abajo hacia arriba: Escape y la trampa de foco solo aplican a la de arriba.
const pila = []
// Contenido de fondo inerte mientras haya hojas modales (aria-modal no basta en varios lectores).
// Contador para pilas de hojas: solo se quita el `inert` cuando se cierra la última.
// Si el candado de la app ya lo puso, no lo toca al soltar.
let inertes = 0
function fondoApp() {
  return document.querySelector('[data-arbol-app]') || document.getElementById('root')
}
function bloquearFondo() {
  inertes += 1
  if (inertes === 1) fondoApp()?.setAttribute('inert', '')
}
function soltarFondo() {
  inertes = Math.max(0, inertes - 1)
  if (inertes === 0 && !document.body.hasAttribute('data-bloqueado')) fondoApp()?.removeAttribute('inert')
}
// Retirada diferida del marcador de historial (así React StrictMode, que monta, desmonta
// y vuelve a montar, no deja entradas duplicadas).
const retiradas = new Map()

// Entradas-marcador "huérfanas": si el historial cae en una entrada con marcador cuya hoja
// ya no está abierta (p. ej. se navegó con la hoja abierta y luego se volvió), se salta
// hacia atrás para que el usuario no tenga que pulsar "atrás" dos veces.
if (typeof window !== 'undefined') {
  // Recarga con una hoja abierta: el marcador sobrevive en history.state pero la hoja no
  if (window.history.state?.__hoja) {
    const { __hoja, ...resto } = window.history.state
    window.history.replaceState(resto, '')
  }
  window.addEventListener('popstate', () => {
    const marca = window.history.state?.__hoja
    if (marca && !pila.includes(marca)) window.history.back()
  })
}

export default function Hoja({
  onCerrar,
  abierta = true,
  titulo,
  ariaLabel,
  role = 'dialog',
  claseFondo = '',
  clasePanel = 'p-6 pb-[max(2rem,env(safe-area-inset-bottom))]',
  capa = 'z-50', // capa (z-index) del fondo; las hojas sobre otras hojas usan una mayor
  testId,
  historial = true, // false si la hoja ya vive en su propia entrada de historial
  children,
}) {
  const id = useId()
  const panel = useRef(null)
  const [fase, setFase] = useState(abierta ? 'abierta' : 'cerrada') // abierta | saliendo | cerrada

  const onCerrarRef = useRef(onCerrar)
  const abiertaRef = useRef(abierta)
  const montada = useRef(true)
  const cerrando = useRef(false)
  const desdeHistorial = useRef(false)
  const ultimosHijos = useRef(children)
  onCerrarRef.current = onCerrar
  abiertaRef.current = abierta
  if (abierta) ultimosHijos.current = children

  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])

  // Desmontaje abrupto (cierre del padre): deja la copia que anima la salida (ver arriba)
  const fondo = useRef(null)
  useLayoutEffect(
    () => () => {
      fantasmaDeSalida(fondo.current)
    },
    []
  )

  // Control por prop: al pasar a abierta=false se anima la salida y luego se desmonta
  useEffect(() => {
    if (abierta) {
      setFase('abierta')
      return undefined
    }
    setFase((f) => (f === 'cerrada' ? f : 'saliendo'))
    const t = setTimeout(() => setFase('cerrada'), DURACION_SALIDA)
    return () => clearTimeout(t)
  }, [abierta])

  // Cierre iniciado por el usuario (Escape, tocar fuera, botón X, atrás): anima y avisa al padre.
  const cerrar = useCallback(() => {
    if (cerrando.current) return
    cerrando.current = true
    setFase('saliendo')
    setTimeout(() => {
      cerrando.current = false
      onCerrarRef.current?.()
      // Si el padre decidió no cerrarla, vuelve a mostrarse
      setTimeout(() => {
        if (montada.current && abiertaRef.current) setFase('abierta')
      }, 50)
    }, DURACION_SALIDA)
  }, [])

  // Historial: una entrada por hoja abierta
  useEffect(() => {
    if (!abierta) return undefined
    if (!pila.includes(id)) pila.push(id)
    const quitarDePila = () => {
      const i = pila.indexOf(id)
      if (i >= 0) pila.splice(i, 1)
    }
    // historial={false}: la hoja ya tiene su propia entrada (p. ej. una ruta con ?cuenta=id);
    // atrás cambia la ubicación y la pantalla la desmonta sola.
    if (!historial) return quitarDePila
    clearTimeout(retiradas.get(id))
    retiradas.delete(id)
    if (window.history.state?.__hoja !== id) {
      window.history.pushState({ ...(window.history.state || {}), __hoja: id }, '')
    }

    function alRetroceder() {
      if (window.history.state?.__hoja !== id) {
        desdeHistorial.current = true
        cerrar()
      }
    }
    window.addEventListener('popstate', alRetroceder)

    return () => {
      window.removeEventListener('popstate', alRetroceder)
      quitarDePila()
      if (desdeHistorial.current) {
        desdeHistorial.current = false
        return
      }
      // Cerrada por la app (guardar, X...): se retira su entrada del historial para que
      // "atrás" no tenga que pasar dos veces por la misma pantalla. Si ya se navegó a
      // otra ruta encima, no se toca el historial.
      retiradas.set(
        id,
        setTimeout(() => {
          retiradas.delete(id)
          if (window.history.state?.__hoja === id) window.history.back()
        }, 0)
      )
    }
  }, [abierta, id, cerrar, historial])

  // Fondo inerte mientras la hoja esté abierta (foco y lectores quedan dentro)
  useEffect(() => {
    if (!abierta) return undefined
    bloquearFondo()
    return soltarFondo
  }, [abierta])

  // Escape: solo la hoja de más arriba
  useEffect(() => {
    if (!abierta) return undefined
    function alTeclear(e) {
      if (panel.current?.closest('[inert]') || document.body.hasAttribute('data-bloqueado')) return // detrás de la pantalla de bloqueo
      if (e.key === 'Escape' && pila[pila.length - 1] === id && !e.defaultPrevented) {
        e.preventDefault()
        cerrar()
      }
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierta, id, cerrar])

  // Foco: entra a la hoja al abrir y vuelve a quien la abrió al cerrar.
  // Quién la abrió se anota DURANTE el render, antes de que un campo con autoFocus (p. ej. «Aportar») se lleve el foco:
  // si se anotara en el efecto, «quien la abrió» sería ese campo, que desaparece al cerrar, y el foco se perdería.
  const quienAbrio = useRef(null)
  const estabaAbierta = useRef(false)
  if (abierta && !estabaAbierta.current && typeof document !== 'undefined') quienAbrio.current = document.activeElement
  estabaAbierta.current = abierta
  useEffect(() => {
    if (!abierta) return undefined
    const previo = quienAbrio.current
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus({ preventScroll: true })
    return () => {
      if (previo && previo.isConnected && typeof previo.focus === 'function') previo.focus({ preventScroll: true })
    }
  }, [abierta])

  // Nombre accesible: si no se pasó titulo/ariaLabel, se toma del primer encabezado de la hoja
  useEffect(() => {
    const el = panel.current
    if (!abierta || !el || ariaLabel || titulo) return
    const h = el.querySelector('h1,h2,h3')
    if (h) {
      if (!h.id) h.id = `${id}-titulo`
      el.setAttribute('aria-labelledby', h.id)
    }
  })

  // Trampa de foco: Tab y Shift+Tab no salen de la hoja
  function alTeclearPanel(e) {
    if (e.key !== 'Tab' || !panel.current) return
    const items = [...panel.current.querySelectorAll(FOCUSABLES)].filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
    if (items.length === 0) {
      e.preventDefault()
      panel.current.focus()
      return
    }
    const primero = items[0]
    const ultimo = items[items.length - 1]
    const activo = document.activeElement
    if (e.shiftKey && (activo === primero || activo === panel.current)) {
      e.preventDefault()
      ultimo.focus()
    } else if (!e.shiftKey && activo === ultimo) {
      e.preventDefault()
      primero.focus()
    }
  }

  // Tocar fuera cierra, pero solo si el toque EMPEZÓ fuera (arrastrar para seleccionar texto
  // dentro de un campo y soltar afuera no debe cerrar la hoja).
  const empezoFuera = useRef(false)

  if (fase === 'cerrada') return null
  const contenido = abierta ? children : ultimosHijos.current

  // Se monta en document.body (portal): un ancestro con transform/filter/contain (p. ej. una
  // pantalla con animación) vuelve `position: fixed` relativo a ese ancestro y la hoja
  // quedaba recortada y sin fondo. En el body siempre cubre el viewport.
  return createPortal(
    <div
      ref={fondo}
      data-testid={testId}
      className={`hoja-fondo fixed inset-0 ${capa} flex items-end md:items-center justify-center bg-ink/40 sheet-backdrop ${
        fase === 'saliendo' ? 'hoja-saliendo' : ''
      } ${claseFondo}`}
      onPointerDown={(e) => {
        empezoFuera.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && empezoFuera.current) cerrar()
      }}
    >
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel || titulo}
        tabIndex={-1}
        onKeyDown={alTeclearPanel}
        className={`hoja-panel sheet-content w-full max-w-[480px] bg-paper rounded-t-[28px] md:rounded-[28px] max-h-[90dvh] overflow-y-auto outline-none ${clasePanel}`}
      >
        {typeof contenido === 'function' ? contenido({ cerrar }) : contenido}
      </div>
    </div>,
    document.body
  )
}
