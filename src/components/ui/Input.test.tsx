import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Input } from '@/components/ui/Input'

/** Accessibility wiring the requirements ask for (§2): labelled field, error tied by aria-describedby. */
describe('Input', () => {
  it('ties the label to the field', () => {
    render(<Input label="Город" name="city" />)

    expect(screen.getByRole('textbox', { name: 'Город' })).toBeInTheDocument()
  })

  it('shows the hint, then swaps it for the error and marks the field invalid', () => {
    render(<Input label="Телефон" name="phone" hint="+380XXXXXXXXX" error="Неверный формат" />)

    const field = screen.getByRole('textbox', { name: 'Телефон' })
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('Неверный формат')
    expect(screen.queryByText('+380XXXXXXXXX')).not.toBeInTheDocument()
  })
})
