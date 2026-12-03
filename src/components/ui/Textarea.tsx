import { useId, type ComponentPropsWithoutRef } from 'react'

type TextareaProps = ComponentPropsWithoutRef<'textarea'> & {
  label: string
  /** Validation message. It is tied to the field with aria-describedby and switches the border. */
  error?: string
  /** Helper text. Replaced by the error when there is one. */
  hint?: string
}

/**
 * The multi-line sibling of `Input` — the same label, the same border states, the same **reserved
 * message line**, so a field that becomes wrong cannot move the form around it (the rule `Input`
 * states, learned twice on the checkout form). It exists because the product form has a 4 000-character
 * description, which is not a one-line field.
 *
 * `min-h-28` is five lines: enough to see what was written without turning the section into a wall,
 * and `resize-y` lets a manager who is reading a long description take more.
 */
export function Textarea({ label, error, hint, id, className = '', ...rest }: TextareaProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-xs uppercase tracking-[0.2em] text-muted">
        {label}
      </label>

      <textarea
        id={fieldId}
        className={`min-h-28 w-full resize-y rounded-sm border bg-cream px-3 py-2 text-base text-ink transition-colors placeholder:text-xs placeholder:text-muted focus:outline-none focus-visible:outline-none ${
          error ? 'border-danger' : 'border-sand'
        } ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />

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
