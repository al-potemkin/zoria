import { Link } from 'react-router'
import { Price } from '@/components/ui/Price'
import { ProductImage } from '@/components/ui/ProductImage'
import type { CartLineView, CartSummary as CartSummaryData } from '@/features/cart/mappers'
import { strings } from '@/lib/strings'

type CompositionProps = {
  views: CartLineView[]
  summary: CartSummaryData
  /** A line is still being checked, so the sum below has not been confirmed by the server yet. */
  provisional: boolean
  /** The read-only form of step two: the same lines, without the links back to the catalogue. */
  plain?: boolean
}

/**
 * The composition of the future order — the same lines the customer saw in the cart, priced
 * with the server values (AGENTS.md §7: a stored price is a display value, never the one the
 * order is built from). A line the warehouse cannot supply stays visible and marked; it is not
 * in the sum, and the page refuses to send such a cart.
 */
export function CheckoutComposition({ views, summary, provisional, plain = false }: CompositionProps) {
  return (
    <section aria-labelledby="checkout-items">
      <h2 id="checkout-items" className="text-base uppercase tracking-[0.2em] text-muted">
        {strings.checkout.itemsTitle}
      </h2>

      <ul className="mt-4">
        {views.map((view) => {
          const unavailable = view.refreshState === 'unavailable'
          const label = `${view.brand} ${view.name}`.trim()

          return (
            <li
              key={view.sku}
              className="flex flex-wrap items-start gap-x-5 gap-y-3 border-t border-sand py-4 first:border-t-0"
            >
              <ProductImage
                src={view.image}
                alt={plain ? '' : label}
                ratio="square"
                className="w-16 shrink-0 sm:w-20"
              />

              <div className="min-w-0 flex-1 basis-48">
                <p className={`font-serif text-lg leading-snug ${unavailable ? 'text-muted' : 'text-ink'}`}>
                  {view.name}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {view.brand} ·{' '}
                  {view.volumeMl === null
                    ? strings.common.notSpecified
                    : strings.cart.volume.replace('{volume}', String(view.volumeMl))}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {strings.checkout.quantity}: <span className="text-ink tabular-nums">{view.quantity}</span>
                </p>
                {unavailable ? (
                  <p className="mt-2 text-sm text-danger">
                    {strings.cart.reasons[view.unavailableReason ?? 'error']} · {strings.cart.excludedFromTotal}
                  </p>
                ) : null}
              </div>

              <Price
                value={view.price * view.quantity}
                className={`ml-auto shrink-0 text-lg ${unavailable ? 'text-muted line-through decoration-danger/60' : ''}`}
              />
            </li>
          )
        })}
      </ul>

      {/* The sum closes the list with the same hairline the rows between the items use — a 2 px
          ink bar was the only heavy rule on the page (owner request). The one sentence about
          what this sum is sits under it, in the cart's voice and the cart's type: same words,
          same size, right-aligned under a right-aligned number. */}
      <div className="mt-4 border-t border-sand pt-4">
        <p className="flex flex-wrap items-baseline justify-end gap-x-4">
          <span className="font-serif text-lg text-muted">
            {provisional ? strings.cart.totalEstimate : strings.cart.total}
          </span>
          <Price value={summary.total} className="font-serif text-3xl" />
        </p>
        <p className="mt-2 text-right text-[11px] text-muted sm:text-xs">{strings.cart.totalHint}</p>
      </div>

      {summary.unavailableLines > 0 ? (
        <p className="mt-3 text-right text-sm text-danger">
          {strings.cart.checkoutBlocked} ·{' '}
          <Link to="/cart" className="underline underline-offset-4">
            {strings.checkout.blocked.toCart}
          </Link>
        </p>
      ) : null}
    </section>
  )
}
