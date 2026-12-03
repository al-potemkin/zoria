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

  /**
   * A placeholder is a hint living inside the box, not a value (owner request, 2026-12-03): at the
   * size of typed text «UUID товара из каталога» read as the field's own name, twice — once in the
   * small capitals above, once in full inside. The **value** keeps 16 px, because below that iOS
   * Safari zooms the page when a field takes focus, and by then the placeholder is gone anyway.
   */
  it('writes the placeholder smaller than the value', () => {
    render(<Input label="Код товара" name="productId" placeholder="UUID товара из каталога" />)

    const input = screen.getByRole('textbox')
    expect(input.className).toContain('placeholder:text-xs')
    expect(input.className).toContain('text-base')
  })

  /**
   * The one place the reservation is given back: a toolbar is a row of boxes that must sit on one
   * line, and the empty line under a field that cannot be invalid is a 21 px gap in that row.
   * Asserted as "there is no slot at all", because a hidden slot would be the same bug in a
   * prettier costume.
   */
  it('gives the message line back when a field stands in a row of controls', () => {
    const { container } = render(
      <Input label="Код товара" name="productId" placeholder="UUID" reserveMessageLine={false} />,
    )

    expect(container.querySelectorAll('p')).toHaveLength(0)
    // A message always wins over the opt-out: nothing may be said without a place to say it.
    const { container: withError } = render(
      <Input label="Код товара" name="productId" error="Не найдено" reserveMessageLine={false} />,
    )
    expect(withError.querySelector('p')).toHaveTextContent('Не найдено')
  })
})
