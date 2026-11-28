import { useId } from 'react'
import type { ComponentPropsWithoutRef } from 'react'

type InputProps = ComponentPropsWithoutRef<'input'> & {
  label: string
  /** Validation message. It is tied to the field with aria-describedby and switches the border. */
  error?: string
  /** Helper text, e.g. a phone format example. Replaced by the error when there is one. */
  hint?: string
}

/** Labelled field: label above, helper/error below, focus ring from the global token. */
export function Input({ label, error, hint, id, className = '', ...rest }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId

  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm text-muted">
        {label}
      </label>

      {/* A text field indicates itself — the caret is where the cursor is — so no ring is
          drawn around it. `focus-visible:outline-none` opts out of the project-wide ring
          defined in index.css, which every other control keeps. */}
      <input
        id={inputId}
        className={`min-h-11 w-full rounded-sm border bg-cream px-3 text-base text-ink transition-colors placeholder:text-muted focus:outline-none focus-visible:outline-none ${
          error ? 'border-danger' : 'border-sand'
        } ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />

      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
