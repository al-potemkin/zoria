import { useId } from 'react'
import type { ComponentPropsWithoutRef } from 'react'

type InputProps = ComponentPropsWithoutRef<'input'> & {
  label: string
  /** Validation message. It is tied to the field with aria-describedby and switches the border. */
  error?: string
  /** Helper text, e.g. a phone format example. Replaced by the error when there is one. */
  hint?: string
  /**
   * Set to `false` in a **row of controls** (a toolbar) where nothing is ever going to be said
   * under the field: the reserved line would stand between the field and the buttons beside it
   * and the three boxes would not sit on one line. Every form keeps the default — see the note on
   * the message line below, which explains why a field that *can* be wrong always reserves it.
   */
  reserveMessageLine?: boolean
}

/** Labelled field: label above, helper/error below, focus ring from the global token. */
export function Input({
  label,
  error,
  hint,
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
    <div className="flex flex-col gap-1.5">
      {/* The label style of the whole app for a field name (owner request): the same small
          capitals the read-only labels use, so «Телефон» above an input and «Телефон» in a
          review list are one thing. */}
      <label htmlFor={inputId} className="text-xs uppercase tracking-[0.2em] text-muted">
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
          className={`min-h-[1.3125rem] ${error ? 'text-sm text-danger' : 'text-xs text-muted'}`}
        >
          {error ?? hint ?? ''}
        </p>
      ) : null}
    </div>
  )
}
