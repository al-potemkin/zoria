import { useId } from 'react'
import type { ComponentPropsWithoutRef } from 'react'

type InputProps = ComponentPropsWithoutRef<'input'> & {
  label: string
  /** Validation message. It is tied to the field with aria-describedby and switches the border. */
  error?: string
  /** Helper text, e.g. a phone format example. Replaced by the error when there is one. */
  hint?: string
  /**
   * `danger` keeps the hint in its own place and its own size but puts it in the colour of a
   * warning (owner request, 2026-12-04: the stocktaking dialog said «Остаток уменьшится…» in a
   * block of its own under the form, while the limit sentence sitting under the field was exactly
   * where the manager was already looking). Not the `error` prop: an error switches the border and
   * takes the hint's place, and here nothing is wrong with the number yet.
   */
  hintTone?: 'muted' | 'danger'
  /**
   * Set to `false` in a **row of controls** (a toolbar) where nothing is ever going to be said
   * under the field: the reserved line would stand between the field and the buttons beside it
   * and the three boxes would not sit on one line. Every form keeps the default — see the note on
   * the message line below, which explains why a field that *can* be wrong always reserves it.
   */
  reserveMessageLine?: boolean
}

/**
 * The three parts of a field, in the order they are stacked: a label, the control, one reserved
 * message line.
 *
 * They are exported because a **row** of fields carries controls that are not fields — the arrows and the
 * trash of the product form — and the only way such a control lands on the same line as the box it acts
 * on, at every width and especially where a row wraps, is to occupy the same three parts itself: as
 * invisible spacers, so the alignment is the layout's and not a magic offset somebody measured.
 */
export const fieldLabelClass = 'text-xs leading-4'
export const fieldGapClass = 'gap-1.5'
export const fieldMessageClass = 'min-h-[1.3125rem]'

/** Labelled field: label above, helper/error below, focus ring from the global token. */
export function Input({
  label,
  error,
  hint,
  hintTone = 'muted',
  id,
  className = '',
  reserveMessageLine = true,
  ...rest
}: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId

  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className={`flex flex-col ${fieldGapClass}`}>
      {/* The label style of the whole app for a field name (owner request): the same small
          capitals the read-only labels use, so «Телефон» above an input and «Телефон» in a
          review list are one thing. */}
      <label htmlFor={inputId} className={`${fieldLabelClass} uppercase tracking-[0.2em] text-muted`}>
        {label}
      </label>

      {/* A text field indicates itself — the caret is where the cursor is — so no ring is
          drawn around it. `focus-visible:outline-none` opts out of the project-wide ring
          defined in index.css, which every other control keeps.

          `placeholder:text-xs` (owner request, 2026-12-03): a placeholder is a hint living inside
          the box, not a value, and at the 16 px of typed text it outshouts the 12 px label above
          the field — «UUID товара из каталога» read as the field's own name in caps twice. The
          **typed** value stays 16 px on purpose: below 16 px iOS Safari zooms the page when a field
          takes focus, and the placeholder is gone by the time anyone types. 12 px keeps
          `text-muted`'s 4.55:1, which is enough — the reduced contrast bar applies to large text
          only, and this is not large text. */}
      <input
        id={inputId}
        className={`min-h-11 w-full rounded-sm border bg-cream px-3 text-base text-ink transition-colors placeholder:text-xs placeholder:text-muted focus:outline-none focus-visible:outline-none ${
          error ? 'border-danger' : 'border-sand'
        } ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />

      {/* The message line is reserved whether or not there is something to say (owner request).
          A sentence that arrives from nothing grows the field, the grid row around it and every
          field under it — the checkout form jumped under the customer's hands at exactly the
          moment they were fixing a mistake. `min-h-[1.3125rem]` (21px) is one `text-sm` line as
          Chromium lays it out, so hint, error and silence occupy the same height. Empty is
          deliberately not the same as absent. One line is reserved, which every message the app
          writes fits (see the note on `strings.checkout.errors.phone`); a long server `errors[]`
          sentence can still wrap and grow the row by a second line.

          `reserveMessageLine={false}` gives the line back to the layout — the only caller that
          asks is the toolbar of the warehouse panel, where a field cannot be wrong and the line
          would only be a gap between the box and the buttons beside it. */}
      {error || hint || reserveMessageLine ? (
        <p
          id={error ? errorId : hint ? hintId : undefined}
          // A live region only when the note has become a warning: the limit of a field is read
          // once, a sentence about what the number the manager is typing is doing is not.
          role={error || (hint && hintTone === 'danger') ? 'status' : undefined}
          className={`${fieldMessageClass} ${
            error ? 'text-sm text-danger' : hintTone === 'danger' ? 'text-xs text-danger' : 'text-xs text-muted'
          }`}
        >
          {error ?? hint ?? ''}
        </p>
      ) : null}
    </div>
  )
}
