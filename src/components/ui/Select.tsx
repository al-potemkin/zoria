import { useId } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import { ChevronDown } from 'lucide-react'

type SelectProps = ComponentPropsWithoutRef<'select'> & {
  label: string
  hint?: string
  /**
   * A validation message, shown in place of the hint — the same shape `Input` has, so a field of one
   * kind does not behave one way and a field of another kind another way. Turns the border red and
   * says what is wrong where the eye already is.
   */
  error?: string
}

/**
 * The labelled dropdown of the management tables (rows per page today, the order status
 * filter with F10c). A native `<select>` is the whole primitive: the keyboard, the reading of
 * the chosen value and the closed list come from the browser, so nothing here has to be
 * re-implemented or tested. `Input` set the label — the same small capitals above the control —
 * so a filter and a form field read as one kind of thing.
 *
 * The control itself wears `.sort-control`, the app's one drawn select (owner request: the size
 * menu on the product page is the look). Under `appearance: base-select` the CSS in
 * `src/index.css` gives it the same list surface, the same rows and the same checkmark as that
 * menu; where it is not supported, the browser draws its own list and only the box above it is
 * ours. The Lucide chevron is the arrow at every width, exactly as on the product page.
 *
 * Its fill stays `bg-cream`, the fill of `Input`: unlike the size menu, this control sits in a
 * toolbar next to a text field, and one row of tools reads as one thing only when the two boxes
 * have the same background.
 */
export function Select({ label, hint, error, id, className = '', children, ...rest }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const hintId = `${selectId}-hint`
  const errorId = `${selectId}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-xs uppercase tracking-[0.2em] text-muted">
        {label}
      </label>

      <span className="relative block">
        <select
          id={selectId}
          className={`sort-control min-h-11 w-full cursor-pointer border bg-cream px-3 pr-9 text-sm text-ink ${
            error ? 'border-danger' : 'border-sand'
          } ${className}`}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          {...rest}
        >
          {children}
        </select>

        <ChevronDown
          size={14}
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        />
      </span>

      {error || hint ? (
        <p
          id={error ? errorId : hintId}
          className={`min-h-[1.3125rem] ${error ? 'text-sm text-danger' : 'text-xs text-muted'}`}
        >
          {error ?? hint ?? ''}
        </p>
      ) : null}
    </div>
  )
}
