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
 * and to its right the brand and the name on one line, in one voice and both a way to get
 * there, with the volume under them; **how many** — the stepper, in the middle; **what it
 * costs** — the sum of this line, and after it the control that removes the row, so the row
 * ends where it began, at its right edge.
 *
 * Both words of the first section are links, so both wear the accent this app colours its ways
 * in — which is also why they are written from one string (`lineWord`): one voice, one size,
 * and they cannot drift apart into two.
 *
 * Three sections need room for the words to stay on their line, so this arrangement starts at
 * `lg`. From the tablet width the first section takes the whole line — where there is room for
 * the brand and the name to keep it — and the other two share the line under it: quantity at
 * the left, money and the basket at the right. Below the small-screen width each of the three
 * takes a line of its own rather than being squeezed into columns the words cannot live in.
 * Nothing is ever moved sideways to be reached by scrolling.
 *
 * `minmax(0, 1fr)` before `auto` is the shape of the track list, and the order is not
 * decoration: an `auto` money column is measured before the flexible one and keeps its
 * max-content width, which can be laid straight over the stepper at a narrow width. A test
 * keeps the two apart.
 */

/** Brand and name: one voice, one size, both a link. See the note above the component. */
const lineWord = 'font-serif text-xl leading-snug'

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
          to it rather than under it: who made it and what it is share one line in one and the
          same voice — one serif, one size (owner request) — and each of them is a way to get
          there: the name to the perfume, the brand to the shelf of that brand in the catalogue.
          The volume, which is the reason this line is not another one, gets the line below. */}
      <div className="flex min-w-0 gap-4 sm:col-span-2 lg:col-span-1">
        <ProductImage
          src={view.image ?? undefined}
          alt={view.name}
          ratio="square"
          className={`w-24 shrink-0 lg:w-28 ${unavailable ? 'opacity-45' : ''}`}
        />

        <div className="flex min-w-0 flex-col gap-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            {view.brand ? (
              <Link
                to={`/catalogue?brand=${encodeURIComponent(view.brand)}`}
                className={lineWord}
              >
                {view.brand}
              </Link>
            ) : null}

            <Link to={`/products/${view.productId}`} className={lineWord}>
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

      {/* 3 · What the line costs, then the way out.
          One number, no words in front of it (owner request): the row has just said which
          perfume and how many, so the money at its end is the sum of those two — «Сумма» and
          «Цена за штуку» only repeated what the row already says. The basket follows with room
          between: it is the end of this row and nothing else, and its name is said to a screen
          reader even though the word is no longer printed. */}
      <div className="flex items-center justify-end gap-x-5 lg:gap-x-7">
        <Price value={view.price * view.quantity} className="text-lg" />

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
