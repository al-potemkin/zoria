import { ChevronDown } from 'lucide-react'
import { strings } from '@/lib/strings'
import { volumeLabel, type ProductVariantView } from '@/features/product-details/mappers'

type VolumeSelectProps = {
  /**
   * The sizes on offer. Only the ones the shop can actually ship belong here (owner
   * request): a size that is not in stock is not a choice, and a menu of choices does not
   * hold dead ends. The page says «Нет в наличии» about the perfume when none of them are.
   */
  variants: ProductVariantView[]
  /** The variant the page has resolved, so the menu always matches the price shown. */
  selectedSku: string | null
  onSelect: (sku: string) => void
}

/**
 * Volumes of one perfume, in a menu (AGENTS.md §7: variants differ only by volume, and the
 * price belongs to the variant). The label is visible and the control is a real `select`, so
 * the keyboard, the announcements and — where `appearance: base-select` is supported — the
 * drawn list come from the platform.
 */
export function VolumeSelect({ variants, selectedSku, onSelect }: VolumeSelectProps) {
  if (variants.length === 0) {
    return <p className="text-sm text-muted">{strings.product.noVariants}</p>
  }

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] uppercase tracking-[0.2em] text-muted">
        {strings.product.volumeLabel}
      </span>

      <span className="relative block">
        <select
          // `.sort-control` is the app's one drawn select: the same tokens, the same list.
          // `.picker-below` is the one thing the size menu asks differently: it never flips
          // above its own control (`src/index.css`).
          className="sort-control picker-below min-h-11 w-full cursor-pointer border border-sand bg-ivory px-3 pr-9 text-sm text-ink"
          value={selectedSku ?? variants[0].sku}
          onChange={(event) => onSelect(event.target.value)}
        >
          {variants.map((variant) => (
            <option key={variant.sku} value={variant.sku}>
              {volumeLabel(variant.volumeMl)}
            </option>
          ))}
        </select>

        <ChevronDown
          size={14}
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        />
      </span>
    </label>
  )
}
