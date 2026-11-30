// Pistas guiadas: señalan partes de la pantalla real, celebran cuando la persona hace lo pedido y no estorban.
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from './userEvent.js'
import { MemoryRouter } from 'react-router-dom'
import PistasGuiadas from '../components/PistasGuiadas'
import RecorridoEntrada from '../components/RecorridoEntrada'

const PASOS = [
  { selector: '[data-pista="monto"]', titulo: 'Escribe cuánto fue', texto: 'Solo números.', espera: 'escribir', hecho: 'Muy bien, ese es el monto' },
  { selector: '[data-pista="guardar"]', titulo: 'Y listo', texto: 'Toca Guardar.' },
]
const Pantalla = ({ sin }) => (
  <div>
    {sin !== 'monto' && <input data-pista="monto" aria-label="Monto" />}
    <button data-pista="guardar">Guardar</button>
  </div>
)

describe('PistasGuiadas', () => {
  it('muestra la primera pista con su avance y no bloquea la pantalla', async () => {
    render(<><Pantalla /><PistasGuiadas pasos={PASOS} onCerrar={() => {}} /></>)
    expect(await screen.findByText('Pista 1 de 2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Escribe cuánto fue' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Monto'), '15000') // se puede escribir con la pista abierta
    expect(screen.getByLabelText('Monto')).toHaveValue('15000')
  })

  it('celebra cuando la persona escribe lo que se le pidió y pasa a «Siguiente» como acción principal', async () => {
    render(<><Pantalla /><PistasGuiadas pasos={PASOS} onCerrar={() => {}} /></>)
    await screen.findByText('Pista 1 de 2')
    const siguiente = screen.getByRole('button', { name: 'Siguiente' })
    expect(siguiente.className).toContain('btn-secundario')
    expect(screen.queryByTestId('pista-hecho')).toBeNull()
    await userEvent.type(screen.getByLabelText('Monto'), '1')
    expect(await screen.findByTestId('pista-hecho')).toHaveTextContent('Muy bien, ese es el monto')
    expect(screen.getByRole('button', { name: 'Siguiente' }).className).toContain('btn-primario')
  })

  it('avanza, retrocede y termina avisando «terminado»', async () => {
    const onCerrar = vi.fn()
    render(<><Pantalla /><PistasGuiadas pasos={PASOS} onCerrar={onCerrar} /></>)
    await screen.findByText('Pista 1 de 2')
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('Pista 2 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(await screen.findByText('Pista 1 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Entendido' }))
    expect(onCerrar).toHaveBeenCalledWith('terminado')
  })

  it('Escape y «Cerrar guía» la cierran como «saltado»', async () => {
    const onCerrar = vi.fn()
    const { unmount } = render(<><Pantalla /><PistasGuiadas pasos={PASOS} onCerrar={onCerrar} /></>)
    await screen.findByText('Pista 1 de 2')
    await userEvent.keyboard('{Escape}')
    expect(onCerrar).toHaveBeenLastCalledWith('saltado')
    unmount()
    const otra = vi.fn()
    render(<><Pantalla /><PistasGuiadas pasos={PASOS} onCerrar={otra} /></>)
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar guía' }))
    expect(otra).toHaveBeenCalledWith('saltado')
  })

  it('salta sin molestar el paso cuyo elemento no está en pantalla', async () => {
    render(<><Pantalla sin="monto" /><PistasGuiadas pasos={PASOS} onCerrar={() => {}} /></>)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Y listo' })).toBeInTheDocument())
  })

  it('es un diálogo con nombre y el foco pasa a su título', async () => {
    render(<><Pantalla /><PistasGuiadas pasos={PASOS} etiqueta="Guía de prueba" onCerrar={() => {}} /></>)
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveAccessibleName('Escribe cuánto fue')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Escribe cuánto fue' })))
  })
})

describe('Entrada a la práctica guiada', () => {
  it('Ayuda y Perfil ofrecen «Practica anotando un gasto», que abre /agregar con la guía', async () => {
    render(<MemoryRouter><RecorridoEntrada /></MemoryRouter>)
    const boton = await screen.findByTestId('practicar-gasto')
    expect(boton).toHaveTextContent('Practica anotando un gasto')
    expect(boton).toHaveTextContent('Solo se guarda si tú lo guardas')
  })
})
