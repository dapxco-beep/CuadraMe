// Categorías: un fallo de carga ya no se disfraza de «No tienes categorías activas» (el proveedor se tragaba el error).
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from './userEvent.js'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({}))
vi.mock('../lib/api', () => ({ api }))
vi.mock('../lib/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 'u1', email: 'a@test.com', nombre: 'Ana' } }) }))

import { DialogosProvider } from '../lib/DialogosContext'
import { ThemeProvider } from '../lib/ThemeContext'
import { CategoriasProvider } from '../lib/CategoriasContext'
import Categorias from '../screens/Categorias'

describe('Categorías: error de carga', () => {
  it('si la API falla dice que no pudo cargar, ofrece Reintentar y no afirma «0 activas»', async () => {
    api.categorias = vi.fn()
      .mockRejectedValueOnce(new Error('Sin conexión. Revisa tu internet.'))
      .mockResolvedValue([{ id: 'c1', nombre: 'Comida', activa: true, orden: 1, tipo: 'expense', es_base: true, movimientos: 3 }])
    api.subcategorias = vi.fn().mockResolvedValue([])
    render(
      <ThemeProvider><DialogosProvider><MemoryRouter><CategoriasProvider><Categorias /></CategoriasProvider></MemoryRouter></DialogosProvider></ThemeProvider>
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión')
    expect(screen.queryByText(/No tienes categorías activas/)).toBeNull()
    expect(screen.queryByTestId('contador-categorias')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Comida')).toBeInTheDocument()
    expect(screen.getByTestId('contador-categorias')).toHaveTextContent('1 activa')
  })
})
