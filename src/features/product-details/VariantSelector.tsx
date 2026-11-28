import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import type { ProductVariantView } from '@/features/product-details/mappers'

type VariantSelectorProps = {
  variants: ProductVariantView[]
  /** The variant the page has resolved, so the chips always match the price shown. */
  selectedSku: string | null
  onSelect: (sku: string) => void
}

/**
 * Volumes of one perfume (AGENTS.md §7: variants differ only by volume, and price belongs
 * to the variant). Out-of-stock volumes are listed and flagged rather than hidden — the
 * product page stays reachable, only adding is blocked.
 */
export function VariantSelector({ variants, selectedSku, onSelect }: VariantSelectorProps) {
  if (variants.length === 0) {
    return <p className="text-sm text-muted">{strings.product.noVariants}</p>
  }

  return (
    <div role="group" aria-label={strings.product.volumeLabel} className="flex flex-wrap gap-2">
      {variants.map((variant) => {
        const selected = variant.sku === selectedSku
        const volume =
          variant.volumeMl === null
            ? strings.common.notSpecified
            : `${variant.volumeMl} ${strings.catalogue.ml}`

        return (
          <button
            key={variant.sku}
            type="button"
            onClick={() => onSelect(variant.sku)}
            aria-pressed={selected}
            className={`inline-flex min-h-11 flex-col items-start justify-center gap-0.5 rounded-sm border px-4 text-sm transition-colors ${
              selected
                ? 'border-ink bg-cream text-ink'
                : 'border-sand bg-transparent text-ink hover:bg-cream'
            } ${variant.inStock ? '' : 'text-muted'}`}
          >
            <span>{volume}</span>
            <span>{variant.price === null ? strings.common.notSpecified : formatPrice(variant.price)}</span>
            {variant.inStock ? null : (
              <span className="text-[11px]">{strings.catalogue.inStockPlate}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
