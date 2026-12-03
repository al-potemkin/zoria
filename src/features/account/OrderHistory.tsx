import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { scrollbarSkin } from '@/components/ui/scrollbar-skin'
import { Skeleton } from '@/components/ui/Skeleton'
import { orderStatusLabel } from '@/features/orders/order-status'
import { useOrderHistory } from '@/features/orders/queries'
import { formatDate } from '@/lib/format'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/**
 * «Мои заказы» — the customer's own orders, newest first, one page of 20 at a time. A row is a
 * link to the order page: the list only shows what `OrderSummaryResponse` carries (date, status,
 * total), and everything else is read where it is authoritative.
 */
export function OrderHistory() {
  // Navigation state inside the section, so it stays out of the URL: the history has no meaning
  // as a link to share, and returning from an order restarts the list where the customer left it.
  const [page, setPage] = useState(0)
  const history = useOrderHistory(page)

  const view = history.data
  const showError = history.error ? toAppError(history.error) : null
  const totalPages = view?.totalPages ?? 0
  const isEmpty = !history.isPending && !showError && (view?.orders.length ?? 0) === 0

  return (
    <section aria-labelledby="account-history" className="pt-8">
      <h2 id="account-history" className="text-2xl">
        {strings.account.history}
      </h2>

      {history.isPending ? (
        <div className="mt-2 flex flex-col" data-testid="history-loading">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-6 border-b border-sand py-5">
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-5 w-28" />
              </div>
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
          <p className="sr-only">{strings.account.historyLoading}</p>
        </div>
      ) : null}

      {showError ? (
        <ErrorState
          topRule={false}
          message={showError.message}
          traceId={showError.traceId}
          onRetry={() => void history.refetch()}
        />
      ) : null}

      {/* `text-muted`, not `text-ink`: an empty state is a note about the page, not a headline
          on it (owner request). */}
      {isEmpty ? <p className="mt-3 text-muted">{strings.account.historyEmptyHint}</p> : null}

      {view && view.orders.length > 0 ? (
        <>
          {/* Five rows, then the list scrolls (owner request) — with the one scrollbar skin of
              the app (the filter block's), so a scrollable region looks like the other one.

              `425px` is five rows of this markup and no more: a row measures **85 px** in Chromium
              (`py-4` top and bottom = 32, the date line `text-sm` = 20, its 2 px gap, the status
              line `text-lg` = 30, plus the 1 px rule) — measured in a browser, not derived, because
              the same row at 375 px wraps the total onto a second line and stands taller. That is
              the price of a cap written in pixels: at a phone width fewer than five rows are
              visible, and the scrollbar — not a cut-off row — is what says so.
              `overscroll-contain` keeps a flick inside the list instead of throwing the whole
              cabinet up and down behind it. */}
          <ul
            className={`content-in mt-2 max-h-[425px] overflow-y-auto overscroll-contain pr-1.5 ${scrollbarSkin}`}
          >
            {view.orders.map((order) => (
              <li key={order.id} className="border-b border-sand">
                <Link
                  to={`/orders/${encodeURIComponent(order.id)}`}
                  className="-mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-sm px-2 py-4"
                >
                  {/* The row says date, status and total; without a word about what it is, two
                      orders on one day are two links with one name. */}
                  <span className="sr-only">{strings.account.openOrder}</span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm text-muted">
                      {strings.account.placedOn} {formatDate(order.createdAt) || strings.common.notSpecified}
                    </span>
                    <span className="text-lg">{orderStatusLabel(order.status)}</span>
                  </span>
                  <Price value={order.totalAmount} className="text-lg" />
                </Link>
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label={strings.account.pagination}
              className="mt-6 flex items-center justify-between gap-4"
            >
              <Button
                variant="secondary"
                disabled={page <= 0 || history.isFetching}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                {strings.account.prevPage}
              </Button>

              <span aria-live="polite" className="text-sm text-muted">
                {strings.account.page
                  .replace('{current}', String(page + 1))
                  .replace('{total}', String(totalPages))}
              </span>

              <Button
                variant="secondary"
                disabled={page + 1 >= totalPages || history.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                {strings.account.nextPage}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
