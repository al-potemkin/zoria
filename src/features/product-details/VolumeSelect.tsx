import { ChevronDown } from 'lucide-react'
import { strings } from '@/lib/strings'
import { volumeLabel, type ProductVariantView } from '@/features/product-details/mappers'

type VolumeSelectProps = {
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
 *
 * A volume that cannot be bought stays in the list and says so, but is `disabled`: it is not
 * a choice, and pressing it would only produce a price the customer cannot pay. A deep link
 * to such a volume still displays it, and the page states «Нет в наличии» once beside the SKU.
 */
export function VolumeSelect({ variants, selectedSku, onSelect }: VolumeSelectProps) {
  if (variants.length === 0) {
    return <p className="text-sm text-muted">{strings.product.noVariants}</p>
  }

  /**
   * When every volume is sold out, «нет в наличии» belongs to the product, not to each of
   * the three options: the page says it once, and the menu stays a list of sizes.
   */
  const nothingInStock = variants.every((variant) => !variant.inStock)

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] uppercase tracking-[0.2em] text-muted">
        {strings.product.volumeLabel}
      </span>

      <span className="relative block">
        <select
          // `.sort-control` is the app's one drawn select: the same tokens, the same list.
          className="sort-control min-h-11 w-full cursor-pointer border border-sand bg-ivory px-3 pr-9 text-sm text-ink"
          value={selectedSku ?? variants[0].sku}
          onChange={(event) => onSelect(event.target.value)}
        >
          {variants.map((variant) => (
            <option key={variant.sku} value={variant.sku} disabled={!variant.inStock}>
              {volumeLabel(variant.volumeMl)}
              {variant.inStock || nothingInStock ? '' : ` (${strings.catalogue.outOfStockOption})`}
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
