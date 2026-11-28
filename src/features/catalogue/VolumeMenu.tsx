import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { strings } from '@/lib/strings'
import { useFadePresence } from '@/components/ui/useFadePresence'
import { scrollbarSkin } from '@/features/catalogue/filter-styles'
import { volumeLabel } from '@/features/product-details/mappers'
import type { ProductVariantView } from '@/features/product-details/mappers'

type VolumeMenuProps = {
  /** The sizes that can be ordered — and only those, so every row of the list is a real choice. */
  variants: ProductVariantView[]
  /** The size the menu is set to. */
  value: ProductVariantView
  onChange: (variant: ProductVariantView) => void
  /**
   * The size the pointer or the keyboard is resting on inside the list, or `null` again when
   * the list let go of it. The card shows that price while the pointer is on the row.
   */
  onPreview: (variant: ProductVariantView | null) => void
}

/**
 * The size choice of a card (owner request): a button that opens a list **downwards**, where
 * every row can be looked at one by one.
 *
 * A native `<select>` cannot do this. Its list is drawn by the operating system: the page
 * never sees the pointer travel over the rows, so no row can be hovered and no price can
 * follow it. Here the rows are elements, so hovering 100 мл can put 100 мл's price on the
 * card while the menu stays open.
 *
 * The list is a `listbox` with focusable rows — arrow keys move, Enter or Space chooses, and
 * Escape goes back to the button. Sizes that are not in stock are not in the list at all
 * (owner request): the card says «Нет в наличии» about the perfume when none of them are.
 *
 * It fades in and out (owner request), so it is not mounted on `open` but on
 * `useFadePresence(open)`: a closed list spends its last 200 ms in the page, drawing them at
 * zero opacity, and leaves when the fade is over. `aria-hidden` and `pointer-events-none`
 * follow `open`, never the mount — the moment the list is closed it has stopped existing for
 * a keyboard, a screen reader or a click, whatever the animation is still doing.
 */
export function VolumeMenu({ variants, value, onChange, onPreview }: VolumeMenuProps) {
  const [open, setOpen] = useState(false)
  const mounted = useFadePresence(open)
  const listId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const rows = useRef(new Map<string, HTMLLIElement>())

  // Opening puts the focus on the size the menu is set to. Nothing else re-runs it: the
  // preview price re-renders this component while the pointer travels, and a stray focus
  // would yank the highlight back under the cursor.
  useEffect(() => {
    if (!open) return
    rows.current.get(value.sku)?.focus()
  }, [open, value.sku])

  /** Only a way out of the list with the keyboard hands the focus back to the button. */
  function close(restoreFocus = false) {
    setOpen(false)
    onPreview(null)
    if (restoreFocus) button.current?.focus({ preventScroll: true })
  }

  function choose(variant: ProductVariantView, restoreFocus = false) {
    onChange(variant)
    close(restoreFocus)
  }

  function moveFocus(from: HTMLElement, delta: number) {
    const sizes = variants.map((variant) => variant.sku)
    const current = sizes.indexOf(from.dataset.sku ?? '')
    const next = current === -1 ? 0 : Math.min(Math.max(current + delta, 0), sizes.length - 1)
    const target = sizes[next] ? rows.current.get(sizes[next]) : undefined
    if (!target) return
    target.focus()
    onPreview(variants[next] ?? null)
  }

  function onRowKeyDown(event: React.KeyboardEvent<HTMLLIElement>) {
    const row = event.currentTarget
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveFocus(row, 1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(row, -1)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      const first = rows.current.get(variants[0]?.sku ?? '')
      first?.focus()
      onPreview(variants[0] ?? null)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      const last = variants[variants.length - 1]
      if (!last) return
      rows.current.get(last.sku)?.focus()
      onPreview(last)
      return
    }
    if (event.key === 'Escape') {
      // Escape closes this list only; the card keeps its panel.
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'Tab') {
      close()
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const chosen = variants.find((variant) => variant.sku === row.dataset.sku)
      if (chosen) choose(chosen, true)
    }
  }

  return (
    // The menu and its button are one area: the pointer leaving this area is the pointer
    // leaving the menu, so the list does not stay open somewhere behind the cursor.
    <span
      className="relative block"
      onPointerLeave={() => {
        if (open) close()
      }}
    >
      <button
        ref={button}
        type="button"
        // `.sort-control` is the app's one drawn control: the same tokens as the sort and as
        // the size list on the product page.
        className="sort-control min-h-11 w-full cursor-pointer border border-sand bg-ivory px-3 pr-9 text-left text-sm text-ink"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${strings.product.volumeLabel}: ${volumeLabel(value.volumeMl)}`}
        onClick={() => (open ? close() : setOpen(true))}
        // The trigger stands for the size the card is set to, not for a size being looked at:
        // the pointer coming back onto it lets go of the preview.
        onPointerEnter={() => onPreview(null)}
        // Arrows are the other way in: the list only ever opens downwards.
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            // The list only opens downwards, so both arrows do the same thing: show it.
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        {volumeLabel(value.volumeMl)}
      </button>

      <ChevronDown
        size={14}
        aria-hidden="true"
        className={`pointer-events-none absolute right-3 top-[1.375rem] -translate-y-1/2 text-muted transition-transform duration-200 motion-reduce:transition-none ${
          open ? 'rotate-180' : ''
        }`}
      />

      {mounted ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={strings.product.volumeLabel}
          // The fade keeps the box in the page; this is what says it is closed. A row that the
          // keyboard had put its focus on is blurred by the browser when the list is finally
          // taken out of the DOM, exactly as it was before the list learned to fade.
          aria-hidden={!open}
          // Downwards, tight against the button, and long enough lists scroll inside the list
          // instead of pushing the card's neighbours away.
          className={`fade-pop absolute inset-x-0 top-full z-40 mt-0.5 max-h-44 overflow-y-auto border border-sand bg-ivory py-1 shadow-soft ${scrollbarSkin} ${
            open ? 'visible opacity-100' : 'invisible opacity-0 pointer-events-none'
          }`}
        >
          {variants.map((variant) => {
            const selected = variant.sku === value.sku
            return (
              <li
                key={variant.sku}
                ref={(node) => {
                  if (node) rows.current.set(variant.sku, node)
                  else rows.current.delete(variant.sku)
                }}
                data-sku={variant.sku}
                role="option"
                aria-selected={selected}
                tabIndex={-1}
                onPointerEnter={() => onPreview(variant)}
                onClick={() => choose(variant)}
                onKeyDown={onRowKeyDown}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm outline-none transition-colors hover:bg-sand/50 focus:bg-sand/60 motion-reduce:transition-none"
              >
                <span>{volumeLabel(variant.volumeMl)}</span>
                {selected ? <Check size={14} aria-hidden="true" className="shrink-0 text-accent" /> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </span>
  )
}
