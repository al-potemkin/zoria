import { useId } from 'react'
import type { ComponentPropsWithoutRef } from 'react'

type SelectProps = ComponentPropsWithoutRef<'select'> & {
  label: string
  hint?: string
}

/**
 * The labelled dropdown of the management tables (rows per page today, the order status
 * filter with F10c). A native `<select>` is the whole primitive: the keyboard, the reading of
 * the chosen value and the closed list come from the browser, so nothing here has to be
 * re-implemented or tested. `Input` set the look — the same small capitals above the control —
 * so a filter and a form field read as one kind of thing.
 */
export function Select({ label, hint, id, className = '', children, ...rest }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const hintId = `${selectId}-hint`

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-xs uppercase tracking-[0.2em] text-muted">
        {label}
      </label>

      <select
        id={selectId}
        className={`min-h-11 rounded-sm border border-sand bg-cream px-3 text-sm text-ink transition-colors focus:outline-2 focus:outline-offset-1 focus:outline-accent ${className}`}
        aria-describedby={hint ? hintId : undefined}
        {...rest}
      >
        {children}
      </select>

      {hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
