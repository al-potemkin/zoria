import type { ReactNode } from 'react'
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

  /** Only an unpaid order with a deadline deserves that explanation. */
  const deadline =
    isAwaitingPayment(order.status) && expiresOn
      ? strings.order.expiresHint.replace('{date}', expiresOn)
      : ''

  return (
    <section aria-labelledby="order-status" className="mt-5">
      {/* `items-start`, not `items-end`: the two blocks hold values of different sizes (a
          serif status and the total), and aligning their bottoms is what pushed their labels
          apart. The labels are the parts that read as a pair (owner request). */}
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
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

      {/* The line is held while the order can still be unpaid; once it is not, the sentence is
          gone for good and so is the space it was reserved in (owner request on the spacing). */}
      {isAwaitingPayment(order.status) ? <HintLine>{deadline}</HintLine> : null}

      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3 text-sm">
        <div className="min-w-0">
          <dt className="text-xs uppercase tracking-[0.2em] text-muted">{strings.order.idLabel}</dt>
          <dd className="mt-1 break-all text-ink">{order.id || notSpecified}</dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-3">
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

      {/* The reserved line of the payment stub: it holds its place only while the stub itself is
          offered, so a paid order does not carry a gap for a message it cannot be told. */}
      {import.meta.env.DEV && devPay ? (
        <HintLine role="status">{devPay.sent ? strings.order.devPayHint : ''}</HintLine>
      ) : null}
    </section>
  )
}

/**
 * A message line whose space exists while the message can still arrive.
 *
 * Both sentences below the status arrive or leave during the life of the page — the deadline
 * disappears when an order stops awaiting payment, the payment stub answers a few seconds after
 * the click — and a line that grows pushes the order number, the buttons and everything under it
 * down (owner request). So the height of the line is reserved whether or not there is a message,
 * the same mechanism as `Input`'s message line: `1.3125rem` is one `text-sm` line (0.875rem ×
 * 1.5) as Chromium lays it out, `2.625rem` is two, because both sentences wrap below `sm`
 * (measured: 404 px and 504 px of text against a 335 px column at 375 px).
 *
 * The caller stops rendering the line once the sentence can no longer come back — an order that
 * is already paid will never be told about a payment deadline again — because holding the space
 * of a message that has left for good is the gap the owner asked to close.
 *
 * The text itself stays conditional: a reserved line must not put a sentence the customer has not
 * been told into the document, and a live region has to change its content to be announced.
 */
function HintLine({ role, children }: { role?: 'status'; children?: ReactNode }) {
  return (
    <p
      role={role}
      className="mt-2 max-w-prose min-h-[2.625rem] text-sm text-muted sm:min-h-[1.3125rem]"
    >
      {children}
    </p>
  )
}
