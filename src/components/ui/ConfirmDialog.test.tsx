import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { strings } from '@/lib/strings'

const props = {
  title: 'Отменить этот заказ?',
  hint: 'Заказ будет отменён. Вернуть его обратно не получится.',
  confirmLabel: 'Отменить заказ',
  onConfirm: vi.fn(),
  onClose: vi.fn(),
}

const reject = () => screen.getByRole('button', { name: 'Отмена' })
const confirm = () => screen.getByRole('button', { name: 'Отменить заказ' })

/**
 * A hand-rolled modal is only as good as the three things a native dialog gives you, so they
 * are tested as if they came from one: the focus arrives, Escape and the backdrop answer "no",
 * and the keyboard cannot walk out of the question while it is on screen.
 */
describe('ConfirmDialog', () => {
  it('asks the question in words a screen reader reads as one dialog', () => {
    render(<ConfirmDialog {...props} />)

    const dialog = screen.getByRole('dialog', { name: props.title })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByText(props.hint)).toBeInTheDocument()
  })

  it('takes the focus on mount and gives it back when it closes', () => {
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Открыть вопрос
          </button>
          {open ? <ConfirmDialog {...props} onClose={() => setOpen(false)} /> : null}
        </>
      )
    }

    render(<Host />)
    const opener = screen.getByRole('button', { name: 'Открыть вопрос' })
    // A click leaves the focus on the control in a browser; jsdom's fireEvent does not, so the
    // test puts it there itself — that is the element the dialog has to find again.
    opener.focus()
    fireEvent.click(opener)

    // The panel, not a button: a destructive verb is never what the customer lands on.
    expect(screen.getByRole('dialog')).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: strings.order.confirm.reject }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('confirms only when the verb is repeated', () => {
    const onConfirm = vi.fn()
    render(<ConfirmDialog {...props} onConfirm={onConfirm} />)

    fireEvent.click(reject())
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.click(confirm())
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('answers "no" to Escape and to a click on the backdrop, but not to one inside itself', () => {
    const onClose = vi.fn()
    render(<ConfirmDialog {...props} onClose={onClose} />)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    const backdrop = screen.getByRole('dialog').parentElement
    expect(backdrop).not.toBeNull()
    fireEvent.mouseDown(backdrop as Element)
    expect(onClose).toHaveBeenCalledTimes(2)

    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('keeps the keyboard inside itself in both directions', () => {
    render(
      <>
        <button type="button">До диалога</button>
        <ConfirmDialog {...props} />
        <button type="button">После диалога</button>
      </>,
    )

    // Tab past the last control: the cycle returns to the first instead of leaking to the page.
    confirm().focus()
    fireEvent.keyDown(confirm(), { key: 'Tab' })
    expect(reject()).toHaveFocus()

    // Shift+Tab past the first: it lands on the last.
    fireEvent.keyDown(reject(), { key: 'Tab', shiftKey: true })
    expect(confirm()).toHaveFocus()
  })

  it('holds both buttons while the request is in flight, so one click is one request', () => {
    render(<ConfirmDialog {...props} busy />)

    expect(confirm()).toBeDisabled()
    expect(confirm()).toHaveAttribute('aria-busy', 'true')
    expect(reject()).toBeDisabled()
  })

  it('shows why the attempt failed, without leaving the question', () => {
    render(<ConfirmDialog {...props} error="Отменить заказ уже нельзя." />)

    expect(screen.getByRole('alert')).toHaveTextContent('Отменить заказ уже нельзя.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
