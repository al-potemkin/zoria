import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Price } from '@/components/ui/Price'
import { formatDateTime, formatDate } from '@/lib/format'
import { strings } from '@/lib/strings'
import { isAwaitingPayment, orderStatusLabel, type OrderAction } from '@/features/orders/order-status'
import type { OrderView } from '@/features/orders/mappers'

type OrderStatusCardProps = {
  order: OrderView
  /** A deliberate refresh is in flight («Обновить» or a window-focus refetch). */
  refreshing: boolean
  onRefresh: () => void
  /** The actions this status may offer — the UI-hint map of `order-status.ts`. */
  actions: readonly OrderAction[]
  onAction: (action: OrderAction) => void
  /**
   * The payment stub, or `null` when it must not exist: the page passes an object only in a
   * dev build and only while the order is unpaid (requirements §1), so nothing of it can
   * reach a production bundle.
   */
  devPay: { pending: boolean; sent: boolean; start: () => void } | null
}

/**
 * The top block of the order page: what the order is, what it costs, where it stands
 * (requirements §1).
 *
 * The line under the status is the **only** explanation the frontend gives: «Заказ создан …»
 * — an order is created, payment is a separate event the backend reports (AGENTS.md §7) — and,
 * while it is still unpaid, the deadline the backend set. Nothing here claims a status the
 * response did not carry, and the buttons are offers, not promises: the backend answers `409`
 * if it disagrees.
 */
export function OrderStatusCard({
  order,
  refreshing,
  onRefresh,
  actions,
  onAction,
  devPay,
}: OrderStatusCardProps) {
  const notSpecified = strings.common.notSpecified
  const createdOn = formatDate(order.createdAt)
  const expiresOn = formatDateTime(order.expiresAt)

  return (
    <section aria-labelledby="order-status" className="mt-8 border-t-2 border-ink pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">
            {strings.order.statusLabel}
          </p>
          <h2 id="order-status" className="mt-1.5 font-serif text-3xl leading-tight">
            {orderStatusLabel(order.status)}
          </h2>
        </div>

        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">{strings.order.total}</p>
          <Price value={order.totalAmount} className="mt-1.5 block text-2xl" />
        </div>
      </div>

      <p className="mt-4 max-w-prose text-sm text-muted">
        {strings.order.created}{' '}
        <span className="text-ink">{createdOn || notSpecified}</span>
      </p>

      {/* Only an unpaid order has a deadline, and only a deadline deserves an explanation. */}
      {isAwaitingPayment(order.status) && expiresOn ? (
        <p className="mt-2 max-w-prose text-sm text-muted">
          {strings.order.expiresHint.replace('{date}', expiresOn)}
        </p>
      ) : null}

      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm">
        <div className="min-w-0">
          <dt className="text-xs uppercase tracking-[0.2em] text-muted">{strings.order.idLabel}</dt>
          <dd className="mt-1 break-all text-ink">{order.id || notSpecified}</dd>
        </div>
      </dl>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        {devPay ? (
          <Button variant="primary" onClick={devPay.start} disabled={devPay.pending}>
            {strings.order.devPay}
          </Button>
        ) : null}

        {actions.map((action) => (
          <Button key={action} variant="secondary" onClick={() => onAction(action)}>
            {action === 'cancel' ? strings.order.cancel : strings.order.requestReturn}
          </Button>
        ))}

        <Button variant="ghost" onClick={onRefresh} disabled={refreshing} className="px-1">
          <RefreshCw
            size={16}
            aria-hidden="true"
            className={refreshing ? 'motion-safe:animate-spin' : undefined}
          />
          {strings.order.refresh}
        </Button>

        {/* The button keeps its own name; what is happening is announced next to it. */}
        <span aria-live="polite" className="text-sm text-muted">
          {refreshing ? strings.order.refreshing : ''}
        </span>
      </div>

      {devPay?.sent ? (
        <p role="status" className="mt-4 max-w-prose text-sm text-muted">
          {strings.order.devPayHint}
        </p>
      ) : null}
    </section>
  )
}
