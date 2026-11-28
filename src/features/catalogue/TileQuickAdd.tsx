import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'
import { strings } from '@/lib/strings'
import { useProductDetail } from '@/features/product-details/queries'
import { AddToCartButton } from '@/features/product-details/AddToCartButton'
import {
  canAdd,
  resolveVariant,
  toProductView,
  volumeLabel,
} from '@/features/product-details/mappers'
import type { CatalogueTile } from '@/features/catalogue/mappers'

/**
 * Quick add (owner request): resting the pointer on a tile — or focusing it with the
 * keyboard — opens a panel under the card with the volumes this perfume comes in and one
 * button. The tile stays a link; the panel is its sibling, so no control is ever nested in
 * another control.
 *
 * The volumes and their SKUs are not in the catalogue list the grid is built from (the
 * contract sends only `volumes[]` and `minPrice`), so the panel reads the product itself —
 * the documented `GET /api/products/{id}` — and only once a tile has actually been hovered:
 * a grid of 20 tiles must not fire 20 requests at rest. After the first hover the panel stays
 * mounted and simply hides, so moving across the row does not re-ask.
 *
 * One available volume means nothing to choose: the size is written as text instead of a menu.
 */
export function TileQuickAdd({ tile }: { tile: CatalogueTile }) {
  const [pickedSku, setPickedSku] = useState<string | null>(null)
  const detail = useProductDetail(tile.id)

  if (detail.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }

  const product = toProductView(detail.data)

  if (detail.isError || !product) {
    // The tile below still opens, so this is a note and not a dead end.
    return <p className="text-xs text-muted">{strings.catalogue.quickAddFailed}</p>
  }

  const variants = product.variants
  const buyable = variants.filter(canAdd)

  if (buyable.length === 0) {
    return <p className="text-sm text-muted">{strings.catalogue.inStockPlate}</p>
  }

  const chosen = resolveVariant(variants, pickedSku)
  const variant = canAdd(chosen) ? chosen : buyable[0]

  return (
    // The group's name is the product: inside a grid, «В корзину» has to be answered by
    // «of which perfume», and the panel is where that answer lives.
    <div
      role="group"
      aria-label={`${tile.brand} ${tile.name}`.trim()}
      className="flex flex-col gap-2"
    >
      {buyable.length === 1 ? (
        <p className="min-h-11 text-sm leading-[2.75rem]">{volumeLabel(variant.volumeMl)}</p>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] uppercase tracking-[0.2em] text-muted">
            {strings.product.volumeLabel}
          </span>

          <span className="relative block">
            <select
              // `.sort-control` is the app's one drawn select: the same tokens, the same list.
              className="sort-control min-h-11 w-full cursor-pointer border border-sand bg-ivory px-3 pr-9 text-sm text-ink"
              value={variant?.sku ?? buyable[0].sku}
              onChange={(event) => setPickedSku(event.target.value)}
            >
              {variants.map((option) => (
                <option key={option.sku} value={option.sku} disabled={!canAdd(option)}>
                  {volumeLabel(option.volumeMl)}
                  {canAdd(option) ? '' : ` (${strings.catalogue.outOfStockOption})`}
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
      )}

      <AddToCartButton product={product} variant={variant} className="gap-1" />
    </div>
  )
}
