import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

// Guía «Conoce tu Inicio» (se abre con /?guia=1 desde Ayuda o Perfil): recorre, sobre la pantalla real, lo que hay en Inicio.
// Solo señala y explica: no toca ni guarda nada. Se baja solo al usarla.
const PistasGuiadas = lazy(() => import('./PistasGuiadas'))
export const CLAVE_GUIA_INICIO = 'cuadrame:guia:inicio'

export const PASOS_GUIA_INICIO = [
  { selector: '[data-pista="saldo"]', titulo: 'Tu plata de un vistazo', texto: 'Esto es lo que tienes disponible hoy: tus ahorros y tu efectivo, menos lo que debes en tarjetas. Más abajo ves cuánto gastaste esta semana.' },
  { selector: 'nav[aria-label="Acciones rápidas"]', titulo: 'Lo que más haces, a un toque', texto: 'Anota un gasto o un ingreso, pasa plata entre tus cuentas o trae los movimientos de tu banco.' },
  { selector: 'nav[aria-label="Navegación principal"] a[aria-label="Agregar movimiento"]', titulo: 'El botón + siempre está ahí', texto: 'Desde cualquier pantalla puedes anotar un movimiento nuevo.' },
  { selector: 'nav[aria-label="Navegación principal"] button[aria-haspopup="dialog"]', titulo: 'Todo lo demás está en «Más»', texto: 'Informes, metas, cuentas, ayuda y tu perfil. Si buscas algo y no lo ves, empieza por ahí.' },
  // En pantalla ancha el menú está a la izquierda: estos dos pasos reemplazan al + y a «Más» (en celular se saltan solos)
  { selector: '[data-pista="agregar-lateral"]', titulo: 'Anota un movimiento desde cualquier pantalla', texto: 'Este botón (o la tecla N) siempre te lleva a anotar un gasto o un ingreso nuevo.' },
  { selector: '[data-pista="buscar-menu"]', titulo: 'Todo está en este menú', texto: 'Si no encuentras algo, escríbelo aquí (o pulsa la tecla /). Informes, metas, cuentas y ayuda están a un clic.' },
]

export default function GuiaInicio() {
  const [params, setParams] = useSearchParams()
  const [abierta, setAbierta] = useState(() => params.get('guia') === '1')
  if (!abierta) return null
  return (
    <Suspense fallback={null}>
      <PistasGuiadas
        pasos={PASOS_GUIA_INICIO}
        etiqueta="Guía de tu pantalla de Inicio"
        onCerrar={(motivo) => {
          setAbierta(false)
          if (motivo === 'terminado') {
            try { localStorage.setItem(CLAVE_GUIA_INICIO, '1') } catch { /* sin almacenamiento */ }
          }
          // Se quita ?guia=1 para que no se vuelva a abrir al recargar
          setParams((previo) => { const n = new URLSearchParams(previo); n.delete('guia'); return n }, { replace: true })
        }}
      />
    </Suspense>
  )
}
