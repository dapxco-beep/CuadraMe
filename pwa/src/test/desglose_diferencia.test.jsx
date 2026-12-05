// «De dónde sale la diferencia»: cada partida con su acción, y nada cambia sin confirmar.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from './userEvent.js'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({}))
vi.mock('../lib/api', () => ({ api }))
import DesgloseDiferencia from '../components/DesgloseDiferencia'

const ITEMS = [
  { tipo: 'de_mas', efecto: 300000, texto: 'Parece leída de más', movimiento_id: 'malo', fecha: '2026-11-05', descripcion: 'Gracias por tu' },
  { tipo: 'sobra', efecto: -33000, texto: 'Está en tu app y tu extracto no lo trae', movimiento_id: 'm2', fecha: '2026-10-23', descripcion: 'Préstamo' },
  { tipo: 'falta', efecto: -5000, texto: 'Está en tu extracto y no en tu app', fingerprint: 'fp1', estado_linea: 'faltante', fecha: '2026-11-02', descripcion: 'Tienda' },
  { tipo: 'lectura', efecto: -45, texto: 'El resumen del banco no suma', fecha: null, descripcion: 'Diferencia del propio extracto' },
]
const montar = (props = {}) => render(
  <MemoryRouter>
    <DesgloseDiferencia items={ITEMS} diferencia={261955} despuesDelCorte={780000} historialId="h1" fechaCorte="2026-11-14" tarjeta {...props} />
  </MemoryRouter>
)

beforeEach(() => {
  api.importarFaltantes = vi.fn().mockResolvedValue({})
  api.cuadreSaldos = vi.fn().mockResolvedValue({})
})

describe('DesgloseDiferencia', () => {
  it('lista cada partida con su descripción y enlaza al movimiento que hay que revisar', () => {
    montar()
    expect(screen.getByText(/De dónde sale la diferencia de/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revisar y borrar' })).toHaveAttribute('href', '/movimientos/malo')
    expect(screen.getByRole('link', { name: 'Revisar este movimiento' })).toHaveAttribute('href', '/movimientos/m2')
    expect(screen.getByTestId('despues-del-corte')).toHaveTextContent('después del corte')
  })

  it('agregar una línea que falta pide confirmación antes de tocar nada', async () => {
    const onHecho = vi.fn()
    montar({ onHecho })
    await userEvent.click(screen.getByRole('button', { name: 'Agregar a mi app' }))
    expect(api.importarFaltantes).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, agregarlo' }))
    expect(api.importarFaltantes).toHaveBeenCalledWith('h1', ['fp1'], {}, null)
    expect(onHecho).toHaveBeenCalled()
  })

  it('corregir el saldo de una tarjeta guarda la deuda en negativo, con los decimales colombianos', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'El saldo que se leyó está mal: corregirlo' }))
    await userEvent.type(screen.getByLabelText(/Cuánto debías al corte/), '120.406,37')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar saldo' }))
    expect(api.cuadreSaldos).toHaveBeenCalledWith({ historial_id: 'h1', saldo_final: -120406.37, fecha_corte: '2026-11-14', confirmar: true })
  })

  it.each([['120406.37', -120406.37], ['120406,37', -120406.37], ['$ 1.250.000', -1250000], ['76.423', -76423]])(
    'entiende «%s» sin multiplicar por cien', async (texto, esperado) => {
      montar()
      await userEvent.click(screen.getByRole('button', { name: 'El saldo que se leyó está mal: corregirlo' }))
      await userEvent.type(screen.getByLabelText(/Cuánto debías al corte/), texto)
      await userEvent.click(screen.getByRole('button', { name: 'Guardar saldo' }))
      expect(api.cuadreSaldos).toHaveBeenCalledWith(expect.objectContaining({ saldo_final: esperado }))
    })

  it('un texto que no es número no se envía', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'El saldo que se leyó está mal: corregirlo' }))
    await userEvent.type(screen.getByLabelText(/Cuánto debías al corte/), 'no sé')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar saldo' }))
    expect(api.cuadreSaldos).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('solo números')
  })

  it('sin partidas ni compras posteriores no pinta nada', () => {
    const { container } = render(<MemoryRouter><DesgloseDiferencia items={[]} /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })
})
