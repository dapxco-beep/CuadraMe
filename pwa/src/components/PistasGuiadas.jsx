import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import Icono from './Icono'

/**
 * Pistas guiadas: señalan, sobre la pantalla REAL, cada parte que hay que tocar o llenar (un anillo alrededor + una
 * tarjeta con una frase corta). No bloquean nada: la persona puede escribir y tocar mientras la pista está abierta, y
 * cuando hace lo que se le pide la pista lo celebra («Muy bien») y deja «Siguiente» como acción principal.
 *
 *  pasos: [{ selector, titulo, texto, espera?: 'escribir' | 'tocar', hecho?: 'Muy bien' }]
 *    - selector: CSS del elemento a señalar (si no está en pantalla, el paso se salta).
 *    - espera 'escribir': se marca hecho al escribir algo en ese campo (o dentro de él).
 *    - espera 'tocar': se marca hecho al tocar ese elemento.
 *  Teclado: Escape cierra; el foco pasa a la tarjeta en cada paso. Con «reducir movimiento» no hay desplazamiento suave.
 *  onCerrar(motivo): 'terminado' | 'saltado'
 */
const MARGEN = 6

function reducirMovimiento() {
  try {
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  } catch {
    return false
  }
}

export default function PistasGuiadas({ pasos, onCerrar, etiqueta = 'Guía paso a paso' }) {
  const idTitulo = useId()
  const tarjeta = useRef(null)
  const titulo = useRef(null)
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)
  const [hecho, setHecho] = useState(false)
  const [alto, setAlto] = useState(0)
  const paso = pasos[i]
  const ultimo = i === pasos.length - 1

  const buscar = useCallback(() => (paso ? document.querySelector(paso.selector) : null), [paso])

  // Si el elemento de este paso no existe (otra pantalla, otro tipo de movimiento), se salta sin molestar.
  useEffect(() => {
    if (!paso) return
    if (!buscar()) {
      if (i < pasos.length - 1) setI(i + 1)
      else onCerrar?.('terminado')
    }
  }, [i, paso, pasos.length, buscar, onCerrar])

  // Mide el elemento, lo trae a la vista y lo sigue si la pantalla cambia (teclado en el celular, giro, scroll).
  useLayoutEffect(() => {
    setHecho(false)
    const el = buscar()
    if (!el) return undefined
    el.scrollIntoView?.({ block: 'center', behavior: reducirMovimiento() ? 'auto' : 'smooth' })
    let cuadro = 0
    const medir = () => {
      cancelAnimationFrame(cuadro)
      cuadro = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect()
        setRect({ x: r.left, y: r.top, w: r.width, h: r.height })
        setAlto(tarjeta.current?.offsetHeight || 0)
      })
    }
    medir()
    const t = setTimeout(medir, 350) // tras el desplazamiento suave
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    window.visualViewport?.addEventListener('resize', medir)
    return () => {
      clearTimeout(t)
      cancelAnimationFrame(cuadro)
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
      window.visualViewport?.removeEventListener('resize', medir)
    }
  }, [i, buscar])

  // «Hecho»: la persona escribió o tocó lo que se le pidió.
  useEffect(() => {
    const el = buscar()
    if (!el || !paso?.espera) return undefined
    const marcar = () => setHecho(true)
    if (paso.espera === 'escribir') {
      const campo = el.matches('input,textarea') ? el : el.querySelector('input,textarea')
      const revisar = () => {
        if ((campo?.value || '').trim()) marcar()
      }
      revisar()
      campo?.addEventListener('input', revisar)
      return () => campo?.removeEventListener('input', revisar)
    }
    el.addEventListener('click', marcar)
    return () => el.removeEventListener('click', marcar)
  }, [i, paso, buscar])

  // El foco pasa a la tarjeta (lector de pantalla) sin quitárselo a un campo que la persona ya esté usando.
  // Depende también de `listo`: en el primer paso la tarjeta aún no existe hasta que se mide el elemento señalado.
  const listo = !!rect
  useEffect(() => {
    if (!listo) return
    const activo = document.activeElement
    const escribiendo = activo && /^(INPUT|TEXTAREA|SELECT)$/.test(activo.tagName)
    if (!escribiendo) titulo.current?.focus({ preventScroll: true })
  }, [i, listo])

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') onCerrar?.('saltado')
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [onCerrar])

  if (!paso || !rect) return null

  const ancho = Math.min(340, window.innerWidth - 24)
  const alturaTarjeta = alto || 170
  const debajo = rect.y + rect.h + MARGEN + 12 + alturaTarjeta <= window.innerHeight - 8
  const arriba = Math.max(8, rect.y - MARGEN - 12 - alturaTarjeta)
  const top = debajo ? rect.y + rect.h + MARGEN + 12 : arriba
  const left = Math.min(Math.max(12, rect.x + rect.w / 2 - ancho / 2), window.innerWidth - ancho - 12)
  const flechaX = Math.min(Math.max(20, rect.x + rect.w / 2 - left), ancho - 20)

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed z-[60] rounded-2xl"
        style={{
          left: rect.x - MARGEN,
          top: rect.y - MARGEN,
          width: rect.w + MARGEN * 2,
          height: rect.h + MARGEN * 2,
          boxShadow: '0 0 0 3px var(--color-accent), 0 0 0 9999px rgba(30, 20, 10, 0.32)',
        }}
      />
      <div
        ref={tarjeta}
        role="dialog"
        aria-labelledby={idTitulo}
        aria-label={etiqueta}
        className="fixed z-[61] rounded-2xl bg-paper-raised border border-line shadow-xl p-4"
        style={{ left, top, width: ancho }}
        data-testid="pista-guiada"
      >
        <span
          aria-hidden="true"
          className="absolute w-3 h-3 rotate-45 bg-paper-raised border-line"
          style={{
            left: flechaX - 6,
            ...(debajo ? { top: -7, borderTop: '1px solid var(--color-line)', borderLeft: '1px solid var(--color-line)' } : { bottom: -7, borderBottom: '1px solid var(--color-line)', borderRight: '1px solid var(--color-line)' }),
          }}
        />
        <p className="t-kicker text-ink-soft">Pista {i + 1} de {pasos.length}</p>
        <h2 id={idTitulo} ref={titulo} tabIndex={-1} className="text-base font-semibold mt-0.5 outline-none">
          {paso.titulo}
        </h2>
        <p className="text-sm text-ink-soft mt-1 leading-relaxed">{paso.texto}</p>
        {hecho && (
          <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-cuadra" data-testid="pista-hecho">
            <Icono icono={Check} tam="sm" /> {paso.hecho || 'Muy bien'}
          </p>
        )}
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={() => onCerrar?.('saltado')} className="min-h-11 px-1 text-sm font-medium text-ink-soft">
            Cerrar guía
          </button>
          <span className="flex-1" />
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className="btn btn-secundario btn-sm">
              Atrás
            </button>
          )}
          <button
            type="button"
            onClick={() => (ultimo ? onCerrar?.('terminado') : setI(i + 1))}
            className={`btn btn-sm ${!paso.espera || hecho ? 'btn-primario' : 'btn-secundario'}`}
          >
            {ultimo ? 'Entendido' : 'Siguiente'}
          </button>
        </div>
      </div>
    </>,
    document.body
  )
}
