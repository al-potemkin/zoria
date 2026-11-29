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

  /**
   * The height of a field must not depend on whether it has a message: when the checkout form
   * grew a sentence under the phone box, everything under it moved (owner request). Silence and
   * a message are one and the same box here.
   */
  it('reserves the message line so an error cannot move the fields below', () => {
    const { container, rerender } = render(<Input label="Город" name="city" />)

    const slots = container.querySelectorAll('p')
    expect(slots).toHaveLength(1)
    const slot = slots[0]
    expect(slot).toBeEmptyDOMElement()
    // One `text-sm` line, which is exactly the height the message will take.
    expect(slot.className).toContain('min-h-[1.3125rem]')

    rerender(<Input label="Город" name="city" error="Заполните это поле" />)

    expect(container.querySelectorAll('p')).toHaveLength(1)
    expect(slot).toHaveTextContent('Заполните это поле')
    expect(screen.getByRole('textbox', { name: 'Город' })).toHaveAccessibleDescription(
      'Заполните это поле',
    )
  })
})
