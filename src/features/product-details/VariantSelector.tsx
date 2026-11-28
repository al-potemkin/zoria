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
 * product page stays reachable, only adding is blocked — and they cannot be pressed: the
 * customer never lands on a price they cannot buy.
 */
export function VariantSelector({ variants, selectedSku, onSelect }: VariantSelectorProps) {
  if (variants.length === 0) {
    return <p className="text-sm text-muted">{strings.product.noVariants}</p>
  }

  /**
   * When every volume is sold out the page states it once, below the cart button, as a fact
   * about the product; repeating «Нет в наличии» on each chip would say the same sentence
   * three times. While something is still buyable, the flag stays on the chip because there
   * it answers "why is this one not pressable?".
   */
  const nothingInStock = variants.every((variant) => !variant.inStock)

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
            // `disabled` is the honest meaning of "not a choice": no click, no keyboard,
            // no focus. The volume, its price and the reason stay on screen and in the
            // accessible name, so nothing is hidden — only the action is taken away.
            disabled={!variant.inStock}
            className={`inline-flex min-h-11 flex-col items-start justify-center gap-0.5 rounded-sm border px-4 text-sm transition-colors ${
              !variant.inStock
                ? 'cursor-not-allowed border-sand bg-transparent text-muted'
                : selected
                  ? 'border-ink bg-cream text-ink'
                  : 'border-sand bg-transparent text-ink hover:bg-cream'
            }`}
          >
            <span>{volume}</span>
            <span>{variant.price === null ? strings.common.notSpecified : formatPrice(variant.price)}</span>
            {variant.inStock || nothingInStock ? null : (
              <span className="text-[11px]">{strings.catalogue.inStockPlate}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
