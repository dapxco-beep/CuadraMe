// Rediseño UX, bloque 2 (2026-11-26): Presupuesto, Metas y Cuentas. Cifras alineadas, errores honestos, un solo sitio para cada dato.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from './userEvent.js'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({}))
vi.mock('../lib/api', () => ({ api }))
vi.mock('../lib/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 'u1', email: 'a@test.com', nombre: 'Ana' } }) }))
vi.mock('../lib/CuentasContext', () => ({ useCuentas: () => ({ cuentas: [], cargando: false, error: '', recargar: vi.fn() }) }))
vi.mock('../lib/CategoriasContext', () => ({
  useCategorias: () => ({ categorias: [], nombres: ['Comida'], cargando: false, recargar: vi.fn(), iconoDe: () => '🍔' }),
}))

import { DialogosProvider } from '../lib/DialogosContext'
import { ThemeProvider } from '../lib/ThemeContext'
import Presupuesto from '../screens/Presupuesto'
import Metas from '../screens/Metas'
import TarjetaCuenta from '../components/TarjetaCuenta'

const montar = (ui) => render(
  <ThemeProvider><DialogosProvider><MemoryRouter>{ui}</MemoryRouter></DialogosProvider></ThemeProvider>
)

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(api, {
    presupuestos: vi.fn().mockResolvedValue([{ id: 'p1', categoria: 'Comida', limite: 400000, gastado: 100000, periodo: 'monthly', alerta_pct: 80, sobre_ajuste: 0, activo: true }]),
    reporteMensual: vi.fn().mockResolvedValue({ top_categorias: [{ categoria: 'Comida', monto: 100000 }] }),
    tendencias: vi.fn().mockResolvedValue({ meses: [], proyeccion: null }),
    flujoCajaFuturo: vi.fn().mockResolvedValue({ saldo_actual: 0, meses: [] }),
    proyeccionPresupuestos: vi.fn().mockResolvedValue(null),
    metas: vi.fn().mockResolvedValue([]),
    metasSugerencias: vi.fn().mockResolvedValue({ metas: {} }),
    consejos: vi.fn().mockResolvedValue({ consejos: [] }),
  })
})

describe('Presupuesto: un fallo de carga no se disfraza de «aún no tienes presupuestos»', () => {
  it('si la API falla dice que no pudo cargar y ofrece Reintentar', async () => {
    api.presupuestos.mockRejectedValueOnce(new Error('Sin conexión. Revisa tu internet.'))
    montar(<Presupuesto />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión')
    expect(screen.queryByText(/Aún no tienes presupuestos/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(screen.getByTestId('gastado-limite')).toBeInTheDocument())
  })
  it('la tarjeta muestra siempre Llevas, Límite y Te queda, y quitar solo aparece en el detalle', async () => {
    montar(<Presupuesto />)
    const cifras = await screen.findByTestId('gastado-limite')
    expect(within(cifras).getByText('Llevas')).toBeInTheDocument()
    expect(within(cifras).getByText('Límite')).toBeInTheDocument()
    expect(within(cifras).getByText('Te queda')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Quitar el presupuesto de Comida/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Ver detalle/ }))
    expect(screen.getByRole('button', { name: /Quitar el presupuesto de Comida/ })).toBeInTheDocument()
  })
})

describe('Metas: progreso, acumulado, objetivo y lo que falta, sin repetir', () => {
  const META = { id: 'm1', nombre: 'Viaje', monto_objetivo: 3000000, monto_actual: 600000, progreso_pct: 20, completada: false, dias_restantes: 30, fecha_objetivo: '2027-01-15T00:00:00' }
  it('la tarjeta lleva Llevas / Objetivo / Te falta y los días que quedan', async () => {
    api.metas.mockResolvedValue([META])
    montar(<Metas />)
    const t = await screen.findByTestId('meta-m1')
    expect(within(t).getByText('Llevas')).toBeInTheDocument()
    expect(within(t).getByText('Objetivo')).toBeInTheDocument()
    expect(within(t).getByText('Te falta')).toBeInTheDocument()
    expect(within(t).getByText(/faltan 30 días/)).toBeInTheDocument()
    expect(within(t).getByText('20 %')).toBeInTheDocument()
  })
  it('una meta completada lo dice una sola vez y no ofrece aportar', async () => {
    api.metas.mockResolvedValue([{ ...META, monto_actual: 3000000, progreso_pct: 100, completada: true, dias_restantes: null }])
    montar(<Metas />)
    const t = await screen.findByTestId('meta-m1')
    expect(within(t).getAllByText('¡Meta completada!')).toHaveLength(1)
    expect(within(t).queryByRole('button', { name: 'Aportar ahora' })).toBeNull()
  })
  it('si falla la carga, Reintentar vuelve a pedirlas', async () => {
    api.metas.mockRejectedValueOnce(new Error('Sin conexión.')).mockResolvedValue([META])
    montar(<Metas />)
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByTestId('meta-m1')).toBeInTheDocument()
  })
})

describe('TarjetaCuenta: el tipo de cuenta vive dentro de la tarjeta', () => {
  const cuenta = { id: 'c1', nombre: 'Bancolombia Ahorros', saldo: 100000, moneda: 'COP', tipo: 'ahorro' }
  it('muestra la etiqueta de tipo bajo el nombre', () => {
    montar(<TarjetaCuenta cuenta={cuenta} etiqueta="Cuenta de ahorros" />)
    expect(screen.getByText('Cuenta de ahorros')).toBeInTheDocument()
  })
  it('no repite la etiqueta cuando es igual al nombre', () => {
    montar(<TarjetaCuenta cuenta={{ ...cuenta, nombre: 'Efectivo' }} etiqueta="Efectivo" />)
    expect(screen.getAllByText('Efectivo')).toHaveLength(1)
  })
})

describe('Cifras largas (iPhone): no se montan unas sobre otras', () => {
  it('las tres cifras de Metas y de Presupuesto saltan de línea en vez de apretarse en tres columnas fijas', async () => {
    api.metas.mockResolvedValue([{ id: 'm1', nombre: 'Casa', monto_objetivo: 1234567890, monto_actual: 1200000000, progreso_pct: 97, completada: false }])
    const { unmount } = montar(<Metas />)
    const t = await screen.findByTestId('meta-m1')
    const dl = t.querySelector('dl')
    expect(dl.className).toMatch(/flex-wrap/)
    expect(dl.className).not.toMatch(/grid-cols-3/)
    unmount()
    montar(<Presupuesto />)
    const cifras = await screen.findByTestId('gastado-limite')
    expect(cifras.className).toMatch(/flex-wrap/)
    expect(cifras.className).not.toMatch(/grid-cols-3/)
  })
})

// Candado: todo carril de chips con scroll horizontal avisa que continúa (borde difuminado + espacio al final),
// para que en un iPhone un chip a medias no parezca un defecto.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
describe('Carriles de chips con scroll horizontal', () => {
  const ARCHIVOS = ['screens/Movimientos.jsx', 'screens/Agregar.jsx', 'screens/CuentasAmigos.jsx', 'screens/DividirGasto.jsx', 'screens/ImportarArchivo.jsx', 'components/PantallaConPestanas.jsx', 'components/SelectorPeriodo.jsx']
  it.each(ARCHIVOS)('%s: sus carriles de chips llevan borde-fade-der', (a) => {
    const lineas = readFileSync(join(process.cwd(), 'src', a), 'latin1').split('\n')
    const carriles = lineas.filter((l) => /overflow-x-auto/.test(l) && /no-scrollbar/.test(l) && /flex/.test(l) && !/snap-x/.test(l))
    expect(carriles.length).toBeGreaterThan(0)
    carriles.forEach((l) => expect(l).toMatch(/borde-fade-(der|lados)/))
  })
})

// Notificaciones: la regla «iPhone sin instalar» es una sola (Perfil y Conexiones la comparten) y el interruptor dice lo que activa.
import { esIphoneSinInstalar } from '../lib/primerUso'
describe('Notificaciones en iPhone', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36'
  const conAgente = (ua, standalone = false) => {
    vi.stubGlobal('navigator', { userAgent: ua, standalone })
    window.matchMedia = () => ({ matches: standalone, addEventListener() {}, removeEventListener() {} })
  }
  it('iPhone en el navegador: hay que instalar primero', () => { conAgente(iphone, false); expect(esIphoneSinInstalar()).toBe(true) })
  it('iPhone con la app ya en la pantalla de inicio: ya puede activarlas', () => { conAgente(iphone, true); expect(esIphoneSinInstalar()).toBe(false) })
  it('Android: no aplica', () => { conAgente(android, false); expect(esIphoneSinInstalar()).toBe(false) })
  it('el interruptor de Perfil nombra lo que realmente activa y no solo «presupuesto»', () => {
    const fuente = readFileSync(join(process.cwd(), 'src', 'screens/Perfil.jsx'), 'latin1')
    expect(fuente).toContain('Notificaciones en este celular')
    expect(fuente).not.toContain('Alertas de presupuesto')
    expect(fuente).toContain('data-testid="ayuda-push"')
  })
})

// Una tarjeta de arranque a la vez en Inicio, y el botón de prueba de notificación.
import { avisoInstalarVisible } from '../components/AvisoInstalar'
describe('Inicio: tarjetas de arranque y notificación de prueba', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'
  const escritorio = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'
  it('en un celular sin instalar el aviso de instalar está visible (y «¿Cómo quieres usar?» espera)', () => {
    vi.stubGlobal('navigator', { userAgent: iphone, standalone: false })
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    try { localStorage.clear() } catch { /* sin almacenamiento */ }
    expect(avisoInstalarVisible()).toBe(true)
  })
  it('en escritorio no hay aviso de instalar, así que no estorba a la otra tarjeta', () => {
    vi.stubGlobal('navigator', { userAgent: escritorio, standalone: false })
    expect(avisoInstalarVisible()).toBe(false)
  })
  it('Perfil trae «Enviarme una prueba» solo con las notificaciones activas y dice si salió', () => {
    const fuente = readFileSync(join(process.cwd(), 'src', 'screens/Perfil.jsx'), 'latin1')
    expect(fuente).toContain('data-testid="probar-notificacion"')
    expect(fuente).toContain("permisoPush === 'granted' && (")
    expect(fuente).toContain('api.pushProbar()')
    expect(fuente).toContain('r?.enviados > 0')
  })
})

// Hojas: al cerrar con Escape el foco vuelve a quien las abrió, aunque tengan un campo con autoFocus (Aportar a una meta)
import { useState } from 'react'
import Hoja from '../components/Hoja'
describe('Hoja: el foco vuelve a quien la abrió', () => {
  function Abridor() {
    const [abierta, setAbierta] = useState(false)
    return (
      <div>
        <button onClick={() => setAbierta(true)}>Aportar ahora</button>
        {abierta && (
          <Hoja onCerrar={() => setAbierta(false)} titulo="Aportar">
            <input autoFocus aria-label="Cuánto aportas" />
          </Hoja>
        )}
      </div>
    )
  }
  it('con un campo autoFocus dentro: el foco entra al campo y al cerrar regresa al botón', async () => {
    render(<Abridor />)
    const boton = screen.getByRole('button', { name: 'Aportar ahora' })
    boton.focus()
    await userEvent.click(boton)
    await waitFor(() => expect(screen.getByLabelText('Cuánto aportas')).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByLabelText('Cuánto aportas')).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aportar ahora' })).toHaveFocus())
  })
})
