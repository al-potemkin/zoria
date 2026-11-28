import { Link } from 'react-router'
import { Trash2 } from 'lucide-react'
import { QuantityStepper } from '@/features/cart/QuantityStepper'
import { useCartStore } from '@/features/cart/cart-store'
import type { CartLineView } from '@/features/cart/mappers'
import { ProductImage } from '@/components/ui/ProductImage'
import { Price } from '@/components/ui/Price'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'

/**
 * One cart line = one variant SKU. Two volumes of one perfume are two rows; the row is the
 * unit that can be removed.
 *
 * An unavailable line (`404`, variant gone, `inStock=false`, refresh failed) is **kept and
 * marked**, muted and excluded from the total by the mapper — it is never dropped silently,
 * only by the user pressing «Удалить».
 *
 * The row is three columns: the photograph, the facts, the money. «Удалить» sits under the
 * photograph, in the photograph's own column — it ends this row and nothing else, so it
 * belongs to the picture that identifies the row, not to the line of facts about the product.
 */
export function CartLineRow({ view }: { view: CartLineView }) {
  const setQuantity = useCartStore((state) => state.setQuantity)
  const remove = useCartStore((state) => state.remove)

  const unavailable = view.refreshState === 'unavailable'
  const reason = view.unavailableReason ?? 'error'

  return (
    <li
      className={`grid grid-cols-[5rem_1fr] items-start gap-x-4 gap-y-4 border-t border-sand py-6 md:grid-cols-[6rem_1fr_auto] ${
        unavailable ? 'text-muted' : 'text-ink'
      }`}
    >
      {/* The photograph's column: the picture, and directly under it the control that removes
          this row. */}
      <div className="flex flex-col">
        <ProductImage
          src={view.image ?? undefined}
          alt={view.name}
          ratio="square"
          className={unavailable ? 'opacity-45' : ''}
        />

        <button
          type="button"
          onClick={() => remove(view.sku)}
          aria-label={strings.cart.removeNamed.replace('{name}', view.name)}
          className="mt-2 inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-muted underline-offset-4 transition-colors hover:text-danger hover:underline motion-reduce:transition-none"
        >
          <Trash2 size={15} aria-hidden="true" />
          {strings.cart.remove}
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        {view.brand ? (
          <span className="text-[11px] uppercase tracking-[0.2em]">{view.brand}</span>
        ) : null}

        <Link
          to={`/products/${view.productId}`}
          className="font-serif text-lg leading-snug hover:text-accent"
        >
          {view.name}
        </Link>

        {view.volumeMl !== null ? (
          <span className="text-sm text-muted">
            {strings.cart.volume.replace('{volume}', String(view.volumeMl))}
          </span>
        ) : null}

        {view.priceChanged && !unavailable ? (
          <span className="mt-1 flex flex-wrap items-baseline gap-2 text-sm text-accent">
            {strings.cart.priceChanged}
            <span className="text-muted line-through">{formatPrice(view.storedPrice)}</span>
          </span>
        ) : null}

        {unavailable ? (
          <span className="mt-1 text-sm text-danger">
            {strings.cart.reasons[reason]} · {strings.cart.excludedFromTotal}
          </span>
        ) : null}
      </div>

      {/* A label and its number share one line — «Цена за штуку 1 450.00 ₴» is one thought,
          not a caption with a footnote under it. The column is `auto` wide so the two of them
          never have to break apart. */}
      <div className="col-span-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 md:col-span-1 md:flex-col md:items-end md:gap-3">
        <QuantityStepper
          value={view.quantity}
          onChange={(quantity) => setQuantity(view.sku, quantity)}
        />

        <div className="flex flex-col md:items-end">
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted">
              {strings.cart.unitPrice}
            </span>
            <Price value={view.price} className="text-sm" />
          </span>

          <span className="mt-1 flex items-baseline gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted">
              {strings.cart.lineTotal}
            </span>
            <Price value={view.price * view.quantity} className="text-lg" />
          </span>
        </div>
      </div>
    </li>
  )
}
