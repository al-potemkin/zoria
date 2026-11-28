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
 * only by the user pressing «Удалить», which is the basket at the end of the row and is named
 * that way to a screen reader.
 *
 * The row is three sections, left to right (owner request): **what it is** — the photograph,
 * and to its right the brand and the name on one line with the volume under them; **how many**
 * — the stepper, in the middle; **what it costs** — the money, and after it the control that
 * removes the row, so the row ends where it began, at its right edge.
 *
 * Three sections need room for the words to stay on their line, so this arrangement starts at
 * `lg`. From the tablet width the first section takes the whole line — where there is room for
 * the brand and the name to keep it — and the other two share the line under it: quantity at
 * the left, money and the basket at the right. Below the small-screen width even that is too
 * much to set side by side — a stepper and two lines of money with their basket need 411 px
 * between them — so each gets a line of its own, right where it is. Nothing is ever moved
 * sideways to be reached by scrolling.
 */
export function CartLineRow({ view }: { view: CartLineView }) {
  const setQuantity = useCartStore((state) => state.setQuantity)
  const remove = useCartStore((state) => state.remove)

  const unavailable = view.refreshState === 'unavailable'
  const reason = view.unavailableReason ?? 'error'

  return (
    <li
      className={`grid grid-cols-1 items-start gap-x-6 gap-y-5 border-t border-sand py-6 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center ${
        unavailable ? 'text-muted' : 'text-ink'
      }`}
    >
      {/* 1 · What it is. The photograph identifies the line, so the words about it stand next
          to it rather than under it: who made it and what it is share one line — the brand is
          the small uppercase voice, the name the serif one — and the volume, which is the
          reason this line is not another one, gets the line below. */}
      <div className="flex min-w-0 gap-4 sm:col-span-2 lg:col-span-1">
        <ProductImage
          src={view.image ?? undefined}
          alt={view.name}
          ratio="square"
          className={`w-20 shrink-0 lg:w-24 ${unavailable ? 'opacity-45' : ''}`}
        />

        <div className="flex min-w-0 flex-col gap-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            {view.brand ? (
              <span className="shrink-0 text-[11px] uppercase tracking-[0.2em]">
                {view.brand}
              </span>
            ) : null}

            <Link
              to={`/products/${view.productId}`}
              className="font-serif text-lg leading-snug hover:text-accent"
            >
              {view.name}
            </Link>
          </p>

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
      </div>

      {/* 2 · How many, alone in the middle. */}
      <div className="justify-self-start">
        <QuantityStepper
          value={view.quantity}
          onChange={(quantity) => setQuantity(view.sku, quantity)}
        />
      </div>

      {/* 3 · What it costs, then the way out.
          A label and its number share one line — «Цена за штуку 1 450.00 ₴» is one thought,
          not a caption with a footnote under it. The basket follows the money with room
          between: it is the end of this row and nothing else, and its name is said to a
          screen reader even though the word is no longer printed. */}
      <div className="flex min-w-0 items-end justify-end gap-x-5 lg:items-center lg:gap-x-7">
        <div className="flex flex-col items-end">
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted">
              {strings.cart.unitPrice}
            </span>
            <Price value={view.price} className="text-sm" />
          </span>

          <span className="mt-1 flex flex-wrap items-baseline justify-end gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted">
              {strings.cart.lineTotal}
            </span>
            <Price value={view.price * view.quantity} className="text-lg" />
          </span>
        </div>

        <button
          type="button"
          onClick={() => remove(view.sku)}
          aria-label={strings.cart.removeNamed.replace('{name}', view.name)}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center text-muted underline-offset-4 transition-colors hover:text-danger hover:underline motion-reduce:transition-none"
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}
