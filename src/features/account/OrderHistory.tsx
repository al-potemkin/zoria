import { useRef } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { scrollbarSkin } from '@/components/ui/scrollbar-skin'
import { Skeleton } from '@/components/ui/Skeleton'
import { orderStatusLabel } from '@/features/orders/order-status'
import { useOrderHistoryPages } from '@/features/orders/queries'
import { formatDate } from '@/lib/format'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'
import { useInfiniteScroll } from '@/lib/use-infinite-scroll'

/**
 * «Мои заказы» — the customer's own orders, newest first, twenty at a time. A row is a link to the
 * order page: the list only shows what `OrderSummaryResponse` carries (date, status, total), and
 * everything else is read where it is authoritative.
 *
 * Six rows are on show; what follows them is behind the list's own scrollbar, and the next page
 * arrives when that scrollbar reaches its end (owner request, 2026-12-05: «в секции с заказами
 * максимальное количество заказов которое должно отображаться одновременно — 6, если больше, то
 * должен появляться скролл. Так как в системе пагинация, то при достижении конца области
 * прокрутки должна подгружаться следующая партия (страница) заказов»). The scroll that asks for
 * the next page is therefore the list's, and `useInfiniteScroll` observes its sentinel against the
 * list, not against the viewport.
 *
 * Two things follow, and both are visible here:
 *
 * — the page counter goes away, because there is no page to announce any more: what is on screen is
 *   «the orders read so far», and the only honest statement about it is the one that appears while
 *   the next twenty are on their way;
 * — the rule under a row says «another order follows», so the final row of what has been read is not
 *   closed with one, and when the next page arrives the rule comes back on its own — the row is no
 *   longer the last, so the class stops applying to it.
 *
 * What is deliberately **not** on the region is `overscroll-contain`. The region this one replaces
 * carried it, and the cabinet broke under it («на странице Кабинет сломан скролл»): measured in
 * Chromium at 1280×900
 * with the pointer on the list and the wheel turned 500 px, `scrollY` stayed 0 while the page's scroll
 * area reached 1420 px below (a number read as page height at the time; the paragraph below is what it
 * really was), and `overscroll-contain` refused to hand the gesture back when the list's own rows
 * ran out — «Управление», the footer and everything else under the list became unreachable. Without
 * it, a flick past the end of the rows chains to the page, which is the browser's default. So:
 * six rows in a box, as asked for, and the rest of the cabinet still one scroll away.
 *
 * What the rest of «сломан скролл» was, and why the region is `relative`.
 * `overscroll-contain` was only half of the defect. Every row carries an `sr-only` span («Открыть
 * заказ», so that two orders on one day are not two links with one name), and `sr-only` is
 * `position: absolute`.
 * A scroll box that is not itself positioned is not the containing block of an absolutely positioned
 * descendant, so those spans belonged to the initial one: the region did not clip them and the
 * document counted them as its own content. Measured in Chromium at 1280×900 with 21 rows read —
 * `body` **1266 px** tall, `documentElement.scrollHeight` **2320**, so the cabinet scrolled **1420**
 * where its own content allowed **366**: **1054 px of nothing** below the footer, and **2763 px** with
 * two pages read. That is the «broken scrolling of the general page» — the page travelled past itself,
 * and the earlier reading of those 1420 px as real page was the same measurement taken from the wrong
 * side. `relative` hands the spans back to the region, which is what Tailwind's own `sr-only` note
 * asks for; the region still scrolls, still ends, and the page stops at its own content again — **366
 * px** for a customer, **493** for a manager (measured: phantom **0** at 21, 41 and 60 rows, at
 * 1280 / 768 / 375). `contain: paint` and `will-change: transform` fix it the same way — all three
 * make the box a containing block — and `isolation: isolate`, which only makes a stacking context, does
 * not: the mechanism is the containing block, not the clipping.
 *
 * A keyboard customer needs nothing extra: every row is a link, and tabbing forward scrolls the
 * region to whatever receives focus.
 */
export function OrderHistory() {
  const history = useOrderHistoryPages()
  const sentinelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const pages = history.data?.pages ?? []
  const orders = pages.flatMap((page) => page.orders)
  const showError = history.error ? toAppError(history.error) : null
  // A failure of the *first* page is the whole section's failure; a failure of a later one leaves
  // what is already read on screen, and the sentence about it belongs at the end of the list.
  const firstPageFailed = pages.length === 0 && showError !== null
  const moreFailed = pages.length > 0 && showError !== null
  const isEmpty = !history.isPending && !showError && orders.length === 0

  const loadMore = () => {
    if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage()
  }
  useInfiniteScroll({
    rootRef: listRef,
    targetRef: sentinelRef,
    onLoadMore: loadMore,
    enabled: history.hasNextPage === true && !history.isFetchingNextPage && !moreFailed,
  })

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

      {firstPageFailed ? (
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

      {orders.length > 0 ? (
        /* Six rows, then the list scrolls (owner request, 2026-12-05). The cap is `6 × 85.44px =
           32.1rem`, and both numbers are measured in Chromium at 1280 px rather than derived: a row
           is the `py-4` (32) around the date line and the status line, plus the 1 px rule — 85.44 px,
           not 85, which is why the cap is 513.6 px and not a round 510: at 510 the sixth row loses a
           third of a pixel and reads as a mistake. Spelled in `rem` and not in px on purpose: the app
           sets `html { font-size: var(--text-base) }`, so a customer who raises their text size moves
           the rows and the cap together and still sees six.

           At a phone width a long price wraps the total onto a second line and the row stands taller,
           so fewer than six fit and the scrollbar — not a cut-off row — is what says there is more.

           `pl-2`/`pr-3.5` against the `-mx-2` of a row: a row's hover background has to bleed past the
           text and must not be cut by the scroll box, so the region keeps exactly that much padding on
           each side — 8 px of bleed, plus the 6 px the skin's scrollbar (`w-1.5`) takes, so no row is
           ever written under it. Measured: `scrollWidth == clientWidth`, so the bleed costs no
           horizontal scrollbar.

           No `overscroll-contain`, and that is the one deliberate omission — the module comment
           carries the measurement of what it cost when it was here. */
        <ul
          ref={listRef}
          className={`content-in relative -mx-2 mt-2 max-h-[32.1rem] overflow-y-auto pl-2 pr-3.5 ${scrollbarSkin}`}
        >
          {orders.map((order) => (
            <li key={order.id} className="border-b border-sand">
              <Link
                to={`/orders/${encodeURIComponent(order.id)}`}
                className="-mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-sm px-2 py-4"
              >
                {/* The row says date, status and total; without a word about what it is, two orders
                    on one day are two links with one name. */}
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

          {/* The end of what has been read. It is observed, not clicked: when it comes into view the
              next page is asked for. `aria-hidden` because the row itself means nothing to a
              screen reader — the sentence inside it is a live region of its own. */}
          {history.hasNextPage || history.isFetchingNextPage || moreFailed ? (
            <li aria-hidden="true" className="border-b-0">
              <div ref={sentinelRef} className="py-4">
                {moreFailed ? (
                  <span role="alert" className="text-sm text-danger">
                    {showError.message}
                  </span>
                ) : (
                  <span role="status" className="text-sm text-muted">
                    {history.isFetchingNextPage
                      ? strings.account.historyLoading
                      : strings.account.historyMore}
                  </span>
                )}
              </div>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  )
}
