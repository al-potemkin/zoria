import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { strings } from '@/lib/strings'
import { scrollbarSkin } from '@/features/catalogue/filter-styles'
import { canAdd, volumeLabel } from '@/features/product-details/mappers'
import type { ProductVariantView } from '@/features/product-details/mappers'

type VolumeMenuProps = {
  /** Every size the perfume is sold in, including the ones that cannot be ordered. */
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
 * The list is a `listbox` with focusable rows — arrow keys move, Enter or Space chooses,
 * Escape goes back to the button, and the size that cannot be ordered is present but
 * unreachable, exactly as it is on the product page.
 */
export function VolumeMenu({ variants, value, onChange, onPreview }: VolumeMenuProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const rows = useRef(new Map<string, HTMLLIElement>())

  const buyable = variants.filter(canAdd)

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
    if (!canAdd(variant)) return
    onChange(variant)
    close(restoreFocus)
  }

  function moveFocus(from: HTMLElement, delta: number) {
    const sizes = buyable.map((variant) => variant.sku)
    const current = sizes.indexOf(from.dataset.sku ?? '')
    const next = current === -1 ? 0 : Math.min(Math.max(current + delta, 0), sizes.length - 1)
    const target = sizes[next] ? rows.current.get(sizes[next]) : undefined
    if (!target) return
    target.focus()
    onPreview(buyable[next] ?? null)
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
      const first = rows.current.get(buyable[0]?.sku ?? '')
      first?.focus()
      onPreview(buyable[0] ?? null)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      const last = buyable[buyable.length - 1]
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

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={strings.product.volumeLabel}
          // Downwards, tight against the button, and long enough lists scroll inside the list
          // instead of pushing the card's neighbours away.
          className={`absolute inset-x-0 top-full z-40 mt-0.5 max-h-44 overflow-y-auto border border-sand bg-ivory py-1 shadow-soft ${scrollbarSkin}`}
        >
          {variants.map((variant) => {
            const enabled = canAdd(variant)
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
                aria-disabled={enabled ? undefined : true}
                tabIndex={-1}
                onPointerEnter={() => onPreview(enabled ? variant : null)}
                onClick={() => choose(variant)}
                onKeyDown={onRowKeyDown}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm outline-none motion-reduce:transition-none ${
                  enabled ? 'hover:bg-sand/50 focus:bg-sand/60' : 'cursor-default text-muted'
                }`}
              >
                <span>
                  {volumeLabel(variant.volumeMl)}
                  {enabled ? '' : ` (${strings.catalogue.outOfStockOption})`}
                </span>
                {selected ? <Check size={14} aria-hidden="true" className="shrink-0 text-accent" /> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </span>
  )
}
