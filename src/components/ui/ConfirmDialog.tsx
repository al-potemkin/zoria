import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { strings } from '@/lib/strings'

type ConfirmDialogProps = {
  title: string
  /** What will happen, in one sentence. */
  hint?: string
  confirmLabel: string
  rejectLabel?: string
  /** While the request is in flight both buttons stop, so one click cannot become two. */
  busy?: boolean
  /**
   * Text of the attempt that just failed (a `409` from the backend, chosen by
   * `lib/errors.ts`). The dialog stays open with it: an action that did not happen must not
   * look like one that did.
   */
  error?: string | null
  /**
   * The question the manager answers before confirming (F10: a quantity for a receipt). The
   * dialog is the only place this value exists, so an error keeps it — the form is not lost.
   */
  children?: ReactNode
  /**
   * `true` makes the panel a `<form>`: `Enter` in a field confirms, and the primary button
   * submits instead of clicking. `Esc` still cancels — the keydown handler above owns it.
   */
  form?: boolean
  onConfirm: () => void
  onClose: () => void
}

/**
 * The confirmation dialog in front of every irreversible action (requirements §1: cancel and
 * return are each "confirmed by the owner" before the request goes out).
 *
 * It is hand-rolled on purpose. Radix is not a dependency of this project and AGENTS.md §4
 * forbids adding what the stack already solves, while the native `<dialog>` element is not an
 * option in the harness this code is verified with: jsdom 31 ships `HTMLDialogElement` without
 * `showModal()`, so the element the tests could least check would be the one in production.
 * What makes a dialog a dialog is spelled out here instead: it takes the focus, Escape closes
 * it, Tab cannot leave it, the layer behind it cannot be reached, and the focus returns to the
 * control that opened it.
 */
export function ConfirmDialog({
  title,
  hint,
  confirmLabel,
  rejectLabel = strings.order.confirm.reject,
  busy = false,
  error = null,
  children,
  form = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const ids = useId()
  const titleId = `${ids}-title`
  const hintId = `${ids}-hint`
  const errorId = `${ids}-error`
  const panelRef = useRef<HTMLDivElement>(null)

  // The focus goes to the panel, not to a button: a screen reader then reads the question
  // before any answer can be triggered, and a destructive button is never pre-focused.
  useEffect(() => {
    const previous = document.activeElement
    panelRef.current?.focus()
    return () => {
      // Back to the control that opened the dialog, unless it has left the page with it.
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return
      const focusable = [
        ...panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]',
        ),
      ]
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      // Nothing outside the panel may be reached while the question is on screen.
      if (!panel.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const panelBody = (
    <>
      <h2 id={titleId} className="font-serif text-2xl leading-tight">
        {title}
      </h2>
      {hint ? (
        <p id={hintId} className="mt-2 max-w-prose text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {children}

      <div className="mt-6 flex flex-wrap gap-3">
        {/* `type="button"` always: inside a form this button must never be the implicit submit. */}
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          {rejectLabel}
        </Button>
        <Button
          type={form ? 'submit' : 'button'}
          variant="primary"
          onClick={form ? undefined : onConfirm}
          disabled={busy}
          aria-busy={busy}
        >
          {confirmLabel}
        </Button>
      </div>
    </>
  )

  return (
    <div
      // The backdrop is not a control, but a click on it is the same "no" as the reject
      // button: it is the usual way out of a question nobody wants to answer.
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/45 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hint ? hintId : error ? errorId : undefined}
        tabIndex={-1}
        className="w-full max-w-md rounded-sm border border-sand bg-ivory p-6 shadow-soft outline-none"
      >
        {form ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              onConfirm()
            }}
          >
            {panelBody}
          </form>
        ) : (
          panelBody
        )}
      </div>
    </div>
  )
}
