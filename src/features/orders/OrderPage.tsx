import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Page } from '@/components/layout/Page'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { OrderDelivery } from '@/features/orders/OrderDelivery'
import { OrderItems } from '@/features/orders/OrderItems'
import { OrderStatusCard } from '@/features/orders/OrderStatusCard'
import { useDevPayment, useOrder, useOrderAction } from '@/features/orders/queries'
import { isAwaitingPayment, orderActions, type OrderAction } from '@/features/orders/order-status'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/**
 * The order page (F8): one order, read from `GET /api/order/{id}` and rendered from the
 * order's own snapshot — items, delivery and money as they were when it was placed, never
 * from the catalogue or the saved profile (AGENTS.md §7).
 *
 * Failures are said by `ErrorState` alone: a `404` gets its own title, a `403` ("this order
 * belongs to somebody else") and a `401` get the Russian text `lib/errors.ts` chooses for
 * their status, and the `traceId` is offered as a support code. A `401` normally cannot happen
 * here — the route is wrapped in `RequireAuth` (F6) — but it is handled rather than assumed
 * away, because a token can expire while the page is open.
 */
export function OrderPage() {
  const { id = '' } = useParams()
  const order = useOrder(id)
  const action = useOrderAction(id)
  const devPay = useDevPayment(id)

  /** Which question the customer is being asked, or `null` when nobody is being asked. */
  const [confirming, setConfirming] = useState<OrderAction | null>(null)

  /** Closing on a rejection also clears the failed attempt, so the next question starts clean. */
  const dismissAction = (): void => {
    setConfirming(null)
    action.reset()
  }

  if (order.isPending) return <OrderSkeleton />

  if (order.isError) {
    const error = toAppError(order.error)
    return (
      <Page>
        <h1 className="border-b border-sand pb-2 text-3xl">{strings.order.title}</h1>
        <ErrorState
          title={error.status === 404 ? strings.order.notFoundTitle : strings.states.errorTitle}
          message={error.message}
          traceId={error.traceId}
          onRetry={() => void order.refetch()}
        />
        <ToHistory className="mt-6" />
      </Page>
    )
  }

  const view = order.data
  if (!view) return null

  const offered = orderActions(view.status)

  return (
    <Page className="content-in">
      {/* The rule the catalogue and the cart put under their title (owner request): one hairline,
          `pb-2` under the word — not a line the status card opens itself, 32 px below the title.

          «В кабинет» is the row's one tall thing (a 44 px touch target), and an in-flow sibling
          that tall pushes the hairline ~7 px further from the word, so from `sm` up it stands on
          the rule instead of sitting inside the row. `sm` is where the column is at least 576 px
          wide and cannot crowd the short word «Заказ» and the link together; below it the row
          wraps as it always did, and the target keeps its full height. */}
      <header className="relative flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-sand pb-2">
        <h1 className="text-3xl">{strings.order.title}</h1>
        <ToHistory className="sm:absolute sm:right-0 sm:bottom-2" />
      </header>

      <OrderStatusCard
        order={view}
        refreshing={order.isFetching}
        onRefresh={() => void order.refetch()}
        actions={offered}
        onAction={setConfirming}
        // Owner-approved payment stub: a dev build only, and only while the order is unpaid.
        devPay={
          import.meta.env.DEV && isAwaitingPayment(view.status)
            ? { pending: devPay.isPending, sent: devPay.isSuccess, start: () => devPay.mutate() }
            : null
        }
      />

      <OrderItems items={view.items} />
      <OrderDelivery delivery={view.delivery} />

      {confirming ? (
        <ConfirmDialog
          // Failing keeps the dialog open with the backend's reason inside it: an action that
          // did not happen must not look like one that did (requirements §1, `409`).
          title={confirming === 'cancel' ? strings.order.confirm.cancelTitle : strings.order.confirm.returnTitle}
          hint={confirming === 'cancel' ? strings.order.confirm.cancelHint : strings.order.confirm.returnHint}
          confirmLabel={confirming === 'cancel' ? strings.order.cancel : strings.order.requestReturn}
          busy={action.isPending}
          error={action.error ? toAppError(action.error).message : null}
          onConfirm={() => action.mutate(confirming, { onSuccess: () => setConfirming(null) })}
          onClose={dismissAction}
        />
      ) : null}
    </Page>
  )
}

function ToHistory({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/account"
      className={`inline-flex min-h-11 items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink ${className}`}
    >
      <ArrowLeft size={16} aria-hidden="true" />
      {strings.nav.account}
    </Link>
  )
}

function OrderSkeleton() {
  return (
    <Page>
      {/* The same shape the loaded page takes: the rule under the title, then the status block
          under the rule. Everything the card will say is here in the order it will be said. */}
      <header className="relative flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-sand pb-2">
        <h1 className="text-3xl">{strings.order.title}</h1>
        <Skeleton className="h-7 w-28 sm:absolute sm:right-0 sm:bottom-2" />
      </header>
      <div aria-hidden="true" className="mt-5">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-7 w-32" />
        </div>
        <Skeleton className="mt-4 h-4 w-64" />
        <Skeleton className="mt-4 h-3 w-32" />
        <Skeleton className="mt-2 h-4 w-48" />
        <Skeleton className="mt-3 h-11 w-full max-w-md" />
        <Skeleton className="mt-8 h-4 w-40" />
        <Skeleton className="mt-2 h-16 w-full" />
        <Skeleton className="mt-3 h-16 w-4/5" />
      </div>
      <p role="status" className="mt-6 text-sm text-muted">
        {strings.order.loading}
      </p>
    </Page>
  )
}
