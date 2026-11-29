import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/button-styles'
import type { CartSummary as CartSummaryData } from '@/features/cart/mappers'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'

/**
 * The sum on this page is a **display value** (requirements §1: the backend prices the
 * order). While any line has not been confirmed by the product endpoint the label says
 * «предварительно» — the number is honest about being provisional.
 *
 * Checkout is a real link (F1 decision). It is replaced by a disabled button while the cart
 * holds a line that cannot be ordered, so the user fixes the cart instead of meeting a
 * guaranteed `409` on the next step.
 */
export function CartSummary({ summary, isRefreshing }: { summary: CartSummaryData; isRefreshing: boolean }) {
  const provisional = isRefreshing || summary.pendingLines > 0
  const blocked = summary.unavailableLines > 0

  return (
    <section
      aria-label={strings.cart.total}
      className="flex flex-col items-start gap-3 border-t border-sand pt-6 pb-2 md:items-end"
    >
      <p className="flex items-baseline gap-3">
        <span className="font-serif text-2xl text-muted">
          {provisional ? strings.cart.totalEstimate : strings.cart.total}
        </span>
        <span className="font-serif text-3xl">{formatPrice(summary.total)}</span>
      </p>

      {blocked ? <p className="text-sm text-danger">{strings.cart.checkoutBlocked}</p> : null}

      {blocked ? (
        <Button disabled className="md:px-10">
          {strings.cart.checkout}
        </Button>
      ) : (
        <Link to="/checkout" className={buttonClass('primary', 'md:px-10')}>
          {strings.cart.checkout}
        </Link>
      )}

      {/* The one sentence about what this sum is, under the button it qualifies: prices and
          stock are checked by the warehouse, so the number above is provisional until that is
          done (owner request). From the small tablet up there is room for the words on one
          line; on a narrow phone the line takes a second turn rather than pushing the page
          sideways. */}
      <p className="text-[11px] text-muted sm:whitespace-nowrap sm:text-xs md:text-right">
        {strings.cart.totalHint}
      </p>
    </section>
  )
}
