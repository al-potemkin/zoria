import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { scrollbarSkin } from '@/components/ui/scrollbar-skin'
import { strings } from '@/lib/strings'

type ConfirmDialogProps = {
  title: string
  /**
   * A value that belongs to the title but must not be set in its font (F10, owner request
   * 2026-12-04): the UUID of an order standing next to «Заказ». A 36-character identifier in
   * serif at 28 px reads like a headline nobody can spell back over the phone, so it is rendered
   * in `titleNoteClass` — same line, its own voice.
   */
  titleNote?: string
  /** What will happen, in one sentence. */
  hint?: string
  /**
   * `null` for a dialog that only **shows** something (F10c: the order card): the primary button
   * is not rendered at all, and the one button left is the label the caller gives `rejectLabel` —
   * «Закрыть» rather than «Отмена», because nothing is being cancelled, a window is being shut.
   */
  confirmLabel: string | null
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
  /**
   * A wider panel, for a dialog that **shows a record** instead of asking one question (F10c: the
   * order card — a delivery block and the lines of an order do not fit in 448 px without becoming
   * a list nobody can scan). Only the measure and the scroll change: `max-w-2xl` against
   * `max-w-md`, the same `w-full`, so a phone still gets the screen minus the gutter, and a record
   * taller than the window scrolls inside the panel instead of pushing the buttons out of reach.
   */
  wide?: boolean
  /**
   * Only read in `wide` mode: the caller's own controls and sentences, kept **outside** the scroll
   * region of a long record, directly above the two buttons. The order card puts its decision buttons
   * and the line that says what happened there (F10c). Ignored in a plain question dialog, where
   * everything already fits without a scroll.
   */
  footer?: ReactNode
  /**
   * The controls the caller adds to the row of buttons (F10c: the decisions of an order — «Отправить»,
   * «Подтвердить возврат»). They sit **before** the dialog's own two, which is the whole point: the way
   * out of the window is then the leftmost control in every state of every record, and a button that
   * does not move between rows is a button a fast click finds.
   *
   * Today they come with `wide` mode, where the record's actions belong under the record and not at the
   * end of its scroll.
   */
  actions?: ReactNode
  onConfirm?: () => void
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
/**
 * The dialogs standing on the screen right now, deepest last. More than one can be open at once
 * (a variant's card opens over a product's card), and each of them listens on `document` for
 * `Escape` and `Tab`. A person answers the deepest one: it owns the Escape key, and only it traps
 * the Tab key — otherwise the dialog behind would steal the focus out of the one in front.
 */
const openDialogs: string[] = []

export function ConfirmDialog({
  title,
  titleNote,
  hint,
  confirmLabel,
  rejectLabel = strings.order.confirm.reject,
  busy = false,
  error = null,
  children,
  form = false,
  wide = false,
  footer,
  actions,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const ids = useId()
  const titleId = `${ids}-title`
  const hintId = `${ids}-hint`
  const errorId = `${ids}-error`
  const panelRef = useRef<HTMLDivElement>(null)

  // This dialog's place in the queue of open ones. `useId` is stable across renders, so the same
  // instance pushes and removes the same token.
  useEffect(() => {
    openDialogs.push(ids)
    return () => {
      const at = openDialogs.indexOf(ids)
      if (at >= 0) openDialogs.splice(at, 1)
    }
  }, [ids])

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
      // Not the deepest dialog on the screen: the question in front of this one owns the key.
      if (openDialogs[openDialogs.length - 1] !== ids) return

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
  }, [onClose, ids])

  const panelBody = (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        {/* Only the title is the dialog's accessible name — see `titleNote`: an identifier standing next
            to it belongs to the same line, but a dialog called «Заказ 5f0a…» is one nobody can quote
            back into `getByRole`, and screen readers would read a UUID as the name of the window. */}
        <h2 id={titleId} className="font-serif text-2xl leading-tight">
          {title}
        </h2>
        {titleNote ? (
          // `[overflow-wrap:anywhere]` because a UUID has no space in it: on a phone the line has to
          // break the identifier instead of pushing the panel wider than the screen.
          <span className="font-mono text-xs text-muted [overflow-wrap:anywhere]">{titleNote}</span>
        ) : null}
      </div>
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
    </>
  )

  const actionsRow = (
    // `mt-6` under a question, `mt-4` under a record's footer: the footer already ends with a line of
    // its own, and the two measures together would be a gap nobody aimed at.
    //
    // One line, always (owner request, 2026-12-04: «Раскладка кнопок «Закрыть» и «Отправить» сломана.
    // После нажатия «Отправить» некорректно смещается расположение кнопок «Отмена» и «Подтвердить».
    // Посмотри на реализацию карточки Пополнить остаток»). It used to be two lines when a record
    // carried its own decisions — «Закрыть» alone under «Отправить» — and answering one of those
    // decisions replaced the whole line with the question's two buttons, so the block changed height
    // and the button the manager was aiming at moved under the cursor.
    //
    // The Replenish card has no such problem because its footer holds two buttons and nothing else.
    // Here it holds the same two in the same place and, to their left, the record's decisions: the
    // actions take the space that is left (`flex-1`) and the dialog's own pair stays pinned to the
    // right edge, so when the actions step out for the question the two buttons that remain do not
    // slide across the panel. Too many decisions for one line and the row wraps, as the row of a
    // table does — nothing is stacked into the footer's height by default.
    <div
      className={`flex flex-wrap items-center gap-3 ${wide ? 'mt-4' : 'mt-6'} ${
        actions ? 'justify-end' : ''
      }`}
    >
      {actions ? <div className="flex flex-1 flex-wrap items-center gap-3">{actions}</div> : null}
      {/* `type="button"` always: inside a form this button must never be the implicit submit. */}
      <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
        {rejectLabel}
      </Button>
      {confirmLabel !== null ? (
        <Button
          type={form ? 'submit' : 'button'}
          variant="primary"
          onClick={form ? undefined : onConfirm}
          disabled={busy}
          aria-busy={busy}
        >
          {confirmLabel}
        </Button>
      ) : null}
    </div>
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
        className={`w-full rounded-sm border border-sand bg-ivory p-6 shadow-soft outline-none ${
          wide ? 'flex max-h-[85vh] w-full max-w-2xl flex-col' : 'max-w-md'
        }`}
      >
        {wide ? (
          // A record long enough to scroll must not put its buttons at the end of that scroll: the
          // order card is 1000 px of delivery and lines on a 900 px window, and a manager who has to
          // scroll to find «Отклонить возврат» — and to scroll again to see what it did — is reading
          // the order twice for nothing. So the record scrolls and the decisions do not: `footer` (the
          // caller's own controls and sentences) and the two buttons of the question stay below it,
          // full-bleed, on a rule. The panel's height is capped, so none of this moves the panel.
          <>
            <div className={`-mx-6 min-h-0 flex-1 overflow-y-auto px-6 ${scrollbarSkin}`}>
              {panelBody}
            </div>
            <div className="-mx-6 shrink-0 border-t border-sand px-6 pt-3">
              {footer}
              {actionsRow}
            </div>
          </>
        ) : form ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              // Optional because a dialog that only shows a record has no confirm at all; such a
              // dialog is not a `form`, so this line is not reached — the `?.` is the guarantee.
              onConfirm?.()
            }}
          >
            {panelBody}
            {actionsRow}
          </form>
        ) : (
          <>
            {panelBody}
            {actionsRow}
          </>
        )}
      </div>
    </div>
  )
}
