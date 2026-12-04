import { Children, isValidElement, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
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
 * The text of every option, as plain strings. `Children.toArray` flattens the `{list.map(...)}` the
 * caller usually passes, so an option reached through an array counts the same as one written out.
 * Anything that is not an `<option>` (an `<optgroup>`, a comment) contributes nothing — the ghost
 * below is only a ruler, and a wrong ruler is worse than none.
 */
function optionTexts(children: ReactNode): string[] {
  const texts: string[] = []
  for (const child of Children.toArray(children)) {
    if (!isValidElement(child) || child.type !== 'option') continue
    texts.push(textOf((child.props as { children?: ReactNode }).children))
  }
  return texts.filter((text) => text !== '')
}

/** The characters a control of this kind will show for a given node: strings and numbers. */
function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((leaf) => (typeof leaf === 'string' || typeof leaf === 'number' ? String(leaf) : ''))
    .join('')
}

/**
 * The labelled dropdown of the management tables (rows per page today, the order status filter with
 * F10c). A native `<select>` is the whole primitive: the keyboard, the reading of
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
 *
 * **The box is as wide as its widest option**, not as wide as the value currently showing (owner
 * request, 2026-12-04: the status filter of the orders panel was 72 px — the width of «Все» — while
 * the list under it was twice as wide, so the manager saw one word and chose from eight). A
 * `base-select` box lays itself out around its selected value, which is why `w-full` alone settled
 * on 72 px: there was nothing in the row of tools wider than the box. So an invisible copy of every
 * option text sits in the same grid cell as the control and decides the cell's width; the control
 * stretches to it. The ghost carries the same font, the same padding and a transparent border, so
 * what it measures is what the control wears. When the option list is not made of plain `<option>`s
 * the ghost stays empty and the browser's own width applies — a missing ruler changes nothing.
 */
export function Select({ label, hint, error, id, className = '', children, ...rest }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const hintId = `${selectId}-hint`
  const errorId = `${selectId}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined
  const texts = optionTexts(children)

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-xs uppercase tracking-[0.2em] text-muted">
        {label}
      </label>

      <span className="relative grid">
        {texts.length > 0 ? (
          // `invisible`, not `hidden`: the point of this element is that it is laid out. Every text
          // in the same cell of its own little grid, so they lie on top of one another and the cell
          // takes the width of the widest without stacking into a column of them.
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1 grid whitespace-nowrap rounded-sm border border-transparent px-3 pr-9 text-sm"
          >
            {texts.map((text, index) => (
              <span key={`${text}-${index}`} className="col-start-1 row-start-1">
                {text}
              </span>
            ))}
          </span>
        ) : null}

        <select
          id={selectId}
          className={`sort-control col-start-1 row-start-1 min-h-11 w-full cursor-pointer border bg-cream px-3 pr-9 text-sm text-ink ${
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
