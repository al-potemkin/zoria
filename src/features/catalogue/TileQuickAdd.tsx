import { useEffect } from 'react'
import { Skeleton } from '@/components/ui/Skeleton'
import { strings } from '@/lib/strings'
import { useProductDetail } from '@/features/product-details/queries'
import { AddToCartButton } from '@/features/product-details/AddToCartButton'
import { VolumeMenu } from '@/features/catalogue/VolumeMenu'
import {
  canAdd,
  resolveVariant,
  toProductView,
  volumeLabel,
} from '@/features/product-details/mappers'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import type { ProductVariantView } from '@/features/product-details/mappers'

type TileQuickAddProps = {
  tile: CatalogueTile
  /** The size the pointer is on in the list, or `null` — the card wears that price. */
  onPreview: (variant: ProductVariantView | null) => void
  /**
   * The size the customer chose for this card, `null` before that. The card owns it and keeps
   * it (owner request): the panel that hides and comes back, and the price the card wears,
   * both stay on the size that was chosen — while the card is on the page.
   */
  chosen: ProductVariantView | null
  /** The card is now set to this size — by the customer's choice, or by what the shop can ship. */
  onPick: (variant: ProductVariantView) => void
}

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
 * One available volume means nothing to choose: the size is written as text in the space the
 * menu would take, instead of a menu.
 *
 * The price the card wears is not decided here — the panel only says which size is being
 * looked at (`onPreview`) and which one the customer chose, so the card can answer with
 * «от …» while nothing is picked and with one real price once something is.
 */
export function TileQuickAdd({ tile, onPreview, chosen, onPick }: TileQuickAddProps) {
  const detail = useProductDetail(tile.id)

  // Read with `showInactive`, so the two silences below can be told apart: “this perfume is not
  // sold” and “we could not read this perfume”. Both come back as `active: false` otherwise.
  const viewed = detail.data ? toProductView(detail.data, { showInactive: true }) : null
  // The panel only ever sells what the storefront sells.
  const product = viewed && viewed.active ? viewed : null
  const buyable = product ? product.variants.filter(canAdd) : []
  const offered = resolveVariant(buyable, chosen?.sku ?? null)
  // The size the panel sells. A choice the shop can no longer ship is not a choice, so the
  // panel falls back to the first size it can sell — and tells the card the same below.
  const variant: ProductVariantView | null = canAdd(offered) ? offered : (buyable[0] ?? null)

  // The card keeps the size it was given (owner request); the one thing allowed to change its
  // mind is the backend. When the chosen size has gone out of stock, the card stops wearing a
  // price for a perfume nobody can order and wears the one the panel is actually offering.
  useEffect(() => {
    if (chosen && variant && chosen.sku !== variant.sku) onPick(variant)
  }, [chosen, variant, onPick])

  if (detail.isPending) {
    return (
      <div className="flex flex-col gap-1" aria-busy="true">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }

  if (viewed && !viewed.active) {
    // Owner decision (2026-12-02): a product taken off the storefront is not buyable anywhere on
    // it — and a manager, for whom the gateway lists it, is told that instead of a load failure.
    return <p className="text-sm text-muted">{strings.common.notOnStorefront}</p>
  }

  if (detail.isError || !product) {
    // The tile below still opens, so this is a note and not a dead end.
    return <p className="text-xs text-muted">{strings.catalogue.quickAddFailed}</p>
  }

  if (!variant) {
    return <p className="text-sm text-muted">{strings.catalogue.inStockPlate}</p>
  }

  return (
    // The group's name is the product: inside a grid, «В корзину» has to be answered by
    // «of which perfume», and the panel is where that answer lives. The size list and the
    // button are one decision, so they sit one step under the other, nothing more.
    <div
      role="group"
      aria-label={`${tile.brand} ${tile.name}`.trim()}
      className="flex flex-col gap-1"
    >
      {buyable.length === 1 ? (
        // The size a menu would have occupied, written into a box of the same measure as the
        // button under it — 44 px, the full width, the same corner — and read from its middle.
        // The frame is ink because it is the only outline the panel draws for a fact; it is
        // still not a control, because there is nothing behind it to choose.
        <p className="flex min-h-11 w-full items-center justify-center rounded-sm border border-ink text-sm">
          {volumeLabel(variant.volumeMl)}
        </p>
      ) : (
        <VolumeMenu
          variants={buyable}
          value={variant}
          onChange={onPick}
          onPreview={onPreview}
        />
      )}

      <AddToCartButton product={product} variant={variant} />
    </div>
  )
}
