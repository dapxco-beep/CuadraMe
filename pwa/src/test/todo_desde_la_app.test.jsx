// Lo que antes había que arreglar por detrás: mover compras a la factura siguiente y pistas antes de ajustar el saldo.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from './userEvent.js'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({}))
vi.mock('../lib/api', () => ({ api }))
vi.mock('../lib/BloqueoContext', () => ({ useBloqueo: () => ({ fmt: (v) => `$${Math.round(v)}` }) }))
import DesgloseDiferencia from '../components/DesgloseDiferencia'
import PistasSaldo from '../components/PistasSaldo'
import { DialogosProvider } from '../lib/DialogosContext'

const SOBRAN = [
  { tipo: 'sobra', efecto: 400411, texto: 'x', movimiento_id: 'a', fecha: '2026-11-13', descripcion: 'Motos A', movible: true },
  { tipo: 'sobra', efecto: 75000, texto: 'x', movimiento_id: 'b', fecha: '2026-11-13', descripcion: 'Motos B', movible: true },
  { tipo: 'sobra', efecto: 9000, texto: 'x', movimiento_id: 't', fecha: '2026-11-10', descripcion: 'Traslado', movible: false },
]
const CUENTA = { id: 't1', nombre: 'Tarjeta', moneda: 'COP' }
const envolver = (ui) => render(<MemoryRouter><DialogosProvider>{ui}</DialogosProvider></MemoryRouter>)

beforeEach(() => {
  api.pasarAlPeriodoSiguiente = vi.fn().mockResolvedValue({ movidos: 1, fecha: '2026-11-15', antes: [{ id: 'a', fecha: '2026-11-13T17:50:00', notas: '' }] })
  api.editarMovimiento = vi.fn().mockResolvedValue({})
  api.pistasSaldo = vi.fn().mockResolvedValue({ pistas: [] })
})

describe('pasar a la factura siguiente', () => {
  it('deja elegir, no incluye traslados, mueve solo lo marcado y se puede deshacer', async () => {
    const onHecho = vi.fn()
    envolver(<DesgloseDiferencia items={SOBRAN} diferencia={484411} historialId="h" fechaCorte="2026-11-14" tarjeta onHecho={onHecho} />)
    await userEvent.click(screen.getByRole('button', { name: 'Elegir cuáles mover' }))
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(api.pasarAlPeriodoSiguiente).not.toHaveBeenCalled()
    await userEvent.click(screen.getAllByRole('checkbox')[1])
    await userEvent.click(screen.getByRole('button', { name: /Sí, mover 1/ }))
    await waitFor(() => expect(api.pasarAlPeriodoSiguiente).toHaveBeenCalledWith(['a'], '2026-11-14'))
    expect(onHecho).toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(api.editarMovimiento).toHaveBeenCalledWith('a', { fecha: '2026-11-13T17:50:00', notas: '' }))
  })

  it('no se ofrece si no hay nada que se pueda mover', () => {
    envolver(<DesgloseDiferencia items={[SOBRAN[2]]} diferencia={9000} historialId="h" fechaCorte="2026-11-14" tarjeta />)
    expect(screen.queryByTestId('pasar-siguiente')).not.toBeInTheDocument()
  })
})

describe('pistas antes de ajustar el saldo', () => {
  const montar = (props) => envolver(<PistasSaldo cuenta={CUENTA} saldoReal={-59640} credito onHecho={vi.fn()} {...props} />)

  it('dice cuánto falta y ofrece registrar el gasto en esa cuenta', () => {
    montar({ diferencia: -40768 })
    expect(screen.getByText('Tu banco dice que debes $40768 más que la app.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar el gasto que falta' })).toHaveAttribute('href', '/agregar?tipo=expense&cuenta=t1')
  })

  it('si el banco dice que debes menos, ofrece registrar el pago', () => {
    montar({ diferencia: 900000 })
    expect(screen.getByRole('link', { name: 'Registrar un pago a la tarjeta' })).toHaveAttribute('href', '/agregar?tipo=transfer&cuenta=t1')
  })

  it('trae un movimiento de otra cuenta solo después de confirmar', async () => {
    api.pistasSaldo.mockResolvedValue({ pistas: [{ tipo: 'otra_cuenta', movimiento_id: 'm9', fecha: '2026-11-21', descripcion: 'Gasolina', monto: 40723, cuenta: 'Ahorros' }] })
    montar({ diferencia: -40768 })
    await userEvent.click(await screen.findByRole('button', { name: 'Fue con esta cuenta' }, { timeout: 3000 }))
    expect(api.editarMovimiento).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, pasarlo' }))
    await waitFor(() => expect(api.editarMovimiento).toHaveBeenCalledWith('m9', { cuenta_id: 't1' }))
  })

  it('una diferencia pequeña es redondeo y no consulta nada', () => {
    montar({ diferencia: -45 })
    expect(screen.getByTestId('pistas-redondeo')).toBeInTheDocument()
    expect(api.pistasSaldo).not.toHaveBeenCalled()
  })
})
