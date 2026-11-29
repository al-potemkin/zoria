import { Link } from 'react-router'
import { CartLineRow } from '@/features/cart/CartLineRow'
import { CartSummary } from '@/features/cart/CartSummary'
import { useCartStore } from '@/features/cart/cart-store'
import { useCartLines } from '@/features/cart/queries'
import { Page } from '@/components/layout/Page'
import { buttonClass } from '@/components/ui/button-styles'
import { pluralRu } from '@/lib/plural'
import { strings } from '@/lib/strings'

/**
 * Cart (AGENTS.md §7): lines by SKU, quantity, removal and an estimated total. Opening this
 * page re-reads every product behind the lines, so a price or a stock change is visible
 * immediately and never applied silently.
 */
export function CartPage() {
  const lines = useCartStore((state) => state.lines)
  const { views, summary, isRefreshing } = useCartLines()

  const count = lines.length
  const linesLabel = strings.cart.linesCount
    .replace('{count}', String(count))
    .replace('{form}', pluralRu(count, strings.cart.linesForms))

  return (
    <Page>
      {/* The same rule the catalogue puts under its title (owner request): one hairline close
          under the word, not a line that appears only where the content happens to start. */}
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-sand pb-2">
        <h1 className="text-3xl">{strings.cart.title}</h1>
        {count > 0 ? (
          // Announces "Обновляем корзину" → the line count, so a refresh is not a silent
          // change of the numbers below.
          <span aria-live="polite" className="text-sm text-muted">
            {isRefreshing ? strings.cart.refreshing : linesLabel}
          </span>
        ) : null}
      </header>

      {count === 0 ? (
        <div className="content-in mt-6 flex flex-col items-start gap-4">
          <h2 className="text-xl">{strings.cart.empty}</h2>
          <p className="max-w-prose text-muted">{strings.cart.emptyHint}</p>
          <Link to="/catalogue" className={buttonClass('primary')}>
            {strings.cart.toCatalogue}
          </Link>
        </div>
      ) : (
        <>
          {/* `mt-4` + the row's own `py-6` land the first line exactly where it was before the
              title grew a `pb-2`; `first:border-t-0` on the rows keeps this page to one rule. */}
          <ul className="mt-4">
            {views.map((view) => (
              <CartLineRow key={view.sku} view={view} />
            ))}
          </ul>

          <CartSummary summary={summary} isRefreshing={isRefreshing} />
        </>
      )}
    </Page>
  )
}
