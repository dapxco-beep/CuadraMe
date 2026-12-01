import { lazy, Suspense, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Compass, Play } from 'lucide-react'
import { useAuth } from '../lib/AuthContext'
import {
  debeAbrirseSolo, guardarRecorrido, leerRecorrido, sePuedeRetomar, TOTAL_PASOS,
} from '../lib/recorrido'
import Icono from './Icono'
// El recorrido (ilustraciones y animaciones) pesa ~20 KB y se ve una sola vez: se baja al abrirlo.
const Recorrido = lazy(() => import('./Recorrido'))

/**
 * Puerta de entrada al recorrido «Conoce CuadraMe en 1 minuto» (4 tarjetas). Es OPCIONAL: nunca se abre solo.
 *  - variante="inicio": una fila discreta bajo el camino de 3 pasos («Conoce CuadraMe en 1 minuto»); si lo
 *    dejó a medias dice «Seguir el recorrido». Desaparece al terminarlo o descartarlo.
 *  - variante="enlace": fila para Perfil y Ayuda: «Ver recorrido otra vez» (o «Continuar recorrido»).
 */
export default function RecorridoEntrada({ variante = 'enlace' }) {
  const { usuario } = useAuth() || {}
  const uid = usuario?.id || 'anon'
  const navegar = useNavigate()
  const [estado, setEstado] = useState(() => leerRecorrido(uid))
  const [abierto, setAbierto] = useState(() => variante === 'inicio' && debeAbrirseSolo(leerRecorrido(uid)))
  const [desde, setDesde] = useState(() => (leerRecorrido(uid).terminado ? 0 : leerRecorrido(uid).paso))

  function abrir() {
    const actual = leerRecorrido(uid)
    setDesde(actual.terminado ? 0 : actual.paso)
    setAbierto(true)
  }

  function alCerrar(motivo) {
    setAbierto(false)
    setEstado(leerRecorrido(uid))
    if (motivo === 'terminado') navegar('/')
  }

  const retomable = sePuedeRetomar(estado)

  return (
    <>
      {variante === 'inicio' ? (
        !estado.terminado &&
        !estado.saltado &&
        !abierto && (
          <section aria-label="Recorrido de CuadraMe" data-testid="recorrido-retomar" className="mx-6 mt-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={abrir}
                className="min-h-11 flex items-center gap-2 text-sm font-semibold text-accent text-left"
              >
                <Icono icono={retomable ? Play : Compass} tam="sm" />
                {retomable ? 'Seguir el recorrido de 1 minuto' : 'Conoce CuadraMe en 1 minuto'}
              </button>
              <button
                type="button"
                onClick={() => setEstado(guardarRecorrido(uid, { saltado: true }))}
                className="min-h-11 px-2 text-xs font-medium text-ink-soft"
              >
                No, gracias
              </button>
            </div>
          </section>
        )
      ) : (
        <section className="mx-6 mt-1">
          <button
            type="button"
            onClick={abrir}
            data-testid="ver-recorrido"
            className="min-h-11 flex items-start gap-2 text-left"
          >
            <Icono icono={Compass} tam="sm" className="text-accent mt-0.5 shrink-0" />
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-accent">
                {estado.terminado || estado.saltado || !estado.empezado ? 'Ver la guía rápida' : 'Continuar la guía rápida'}
              </span>
              <span className="t-apoyo">Conoce CuadraMe en 1 minuto ({TOTAL_PASOS} tarjetas)</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => navegar('/agregar?guia=1')}
            data-testid="practicar-gasto"
            className="min-h-11 flex items-start gap-2 text-left mt-1"
          >
            <Icono icono={Play} tam="sm" className="text-accent mt-0.5 shrink-0" />
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-accent">Practica anotando un gasto</span>
              <span className="t-apoyo">Te señalo cada parte de la pantalla. Solo se guarda si tú lo guardas.</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => navegar('/?guia=1')}
            data-testid="conocer-inicio"
            className="min-h-11 flex items-start gap-2 text-left mt-1"
          >
            <Icono icono={Compass} tam="sm" className="text-accent mt-0.5 shrink-0" />
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-accent">Conoce tu Inicio</span>
              <span className="t-apoyo">Un recorrido por lo que ves al abrir CuadraMe. No toca nada.</span>
            </span>
          </button>
        </section>
      )}
      {abierto && (
        <Suspense fallback={null}>
          <Recorrido desde={desde} onCerrar={alCerrar} />
        </Suspense>
      )}
    </>
  )
}
