import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { Skeleton } from '@/components/ui/Skeleton'
import { adminErrorMessage } from '@/features/admin/errors'
import type { OrderFilters } from '@/features/admin/orders/filters'
import { toCardView, type OrderCardLine, type OrderCardView } from '@/features/admin/orders/mappers'
import { useOrderCard, useOrderDecision } from '@/features/admin/orders/queries'
import { managerActions, orderStatusLabel, type ManagerOrderAction } from '@/features/orders/order-status'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'

const copy = strings.admin.orders
const labels = copy.columns
const details = copy.details

/** The label above a value in this card. Same voice as a table header, because it does the same job. */
const fieldLabelClass = 'text-xs uppercase tracking-[0.2em] text-muted'

const actionQuestion: Record<ManagerOrderAction, string> = {
  ship: copy.questions.ship,
  confirmReturn: copy.questions.confirmReturn,
  rejectReturn: copy.questions.rejectReturn,
}

const actionNotice: Record<ManagerOrderAction, string> = {
  ship: copy.notice.ship,
  confirmReturn: copy.notice.returnConfirmed,
  rejectReturn: copy.notice.returnRejected,
}

type OrderCardDialogProps = {
  /** Whose order this card shows — read from `GET /api/order/manage/{id}`, never from the row. */
  id: string
  /** The panel's list state: the row of the order being decided is patched in that cached page. */
  filters: OrderFilters
  /**
   * The action the manager pressed in the list. The requirements want the buttons in the list **and**
   * the contents seen before the decision ("from the list, the order contents are opened first"), so
   * the row's button opens this card with that action already chosen: the question appears as soon as
   * the order is on screen, above its own contents. `null` for «Подробнее».
   */
  initialAction?: ManagerOrderAction | null
  onClose: () => void
}

/**
 * The order card: what the order is, and the one decision the manager is allowed to make on it.
 *
 * It is the same `ConfirmDialog` as every irreversible action in this app, in its `wide` measure —
 * one trap, one Escape, one Tab cycle, and the question and the record inside it. The card does not
 * show the row's data and then ask for permission elsewhere: it reads `GET /api/order/manage/{id}`
 * and renders **that snapshot** (its own `delivery`, its own `items`), because the requirements say
 * plainly that the details are the order's own, not the current catalogue and not the buyer's
 * profile.
 */
export function OrderCardDialog({ id, filters, initialAction = null, onClose }: OrderCardDialogProps) {
  const card = useOrderCard(id)
  const [pending, setPending] = useState<ManagerOrderAction | null>(initialAction)
  const [done, setDone] = useState<ManagerOrderAction | null>(null)

  const decision = useOrderDecision(filters)

  const view = toCardView(card.order)
  const decisionError = decision.error ? adminErrorMessage(toAppError(decision.error)) : null
  const cardError = card.error ? adminErrorMessage(toAppError(card.error)) : null

  const actions = view ? managerActions(view.status) : []
  // The question is only ever asked about a status the freshly read order still reports. A row can
  // be stale — the queue is worked by more than one pair of hands — and then the button that opened
  // this card is not offered: nothing is sent, and the line below says so.
  const chosen = pending !== null && actions.includes(pending) ? pending : null
  const ask = chosen !== null && view !== null
  const stale = pending !== null && view !== null && chosen === null && done === null
  const message =
    done !== null ? actionNotice[done] : stale ? copy.stale : chosen !== null && ask ? actionQuestion[chosen] : null

  function reject(): void {
    // While the question is up, «Отмена» and Escape answer it and leave the card open: closing the
    // record because a question was refused would send the manager back to the list for nothing.
    if (ask) setPending(null)
    else onClose()
  }

  return (
    <ConfirmDialog
      wide
      // The order's own id, in full, next to the one word it belongs to (owner request, 2026-12-04):
      // a UUID in serif at 28 px is a headline nobody can spell back over the phone, so the word is the
      // title and the number keeps a font that says "copy this, do not read it". The list prints eight
      // characters; this is where the whole one is taken from.
      title={details.title}
      titleNote={view?.id ?? id}
      // The decisions of this order, in the row of buttons under the record and to the right of «Закрыть»
      // — which therefore stays the leftmost control in every state of every order.
      actions={
        view !== null && !ask && done === null
          ? actions.map((action) => (
              <Button
                key={action}
                variant="secondary"
                className="min-h-9! px-4 text-sm pointer-coarse:min-h-11!"
                disabled={decision.isPending}
                onClick={() => setPending(action)}
              >
                {copy.actions[action]}
              </Button>
            ))
          : null
      }
      confirmLabel={ask ? copy.actions.confirm : null}
      rejectLabel={ask ? copy.actions.cancel : copy.actions.close}
      busy={decision.isPending}
      error={decisionError}
      // Below the scroll of a long record, always on screen: the one line that says what happened, and
      // under it the buttons. Both are there before they have anything to say — the rule `Input` states
      // for a field, and the rule this app learned the hard way twice (owner request, F10b): a panel
      // whose content arrives later moves, and the buttons move with it. Because this footer never
      // changes height, the record above it cannot grow or jump.
      //
      // While the question is up, the record's decisions step out of the row and the question's two
      // answers take their place: an answer does not move the «Подтвердить» the manager is aiming at.
      footer={
        <p
          role="status"
          // `max-w-prose`: the sentence asks the manager to agree to something, and a sentence that runs
          // the full width of a 672 px panel under a rule is the one line of this window that must be
          // read (owner request, 2026-12-04: the ship question sat too far right, under the buttons).
          className={`min-h-[1.3125rem] max-w-prose text-sm leading-snug ${
            done !== null ? 'text-success' : stale ? 'text-muted' : ''
          }`}
        >
          {message}
        </p>
      }
      onClose={reject}
      onConfirm={() => {
        if (chosen !== null) {
          const action = chosen
          // Per-call callback, on top of the cache work the mutation always does: the question is
          // answered, the record stays open and says what it did. On failure nothing is set here — the
          // question stays where it was, with the backend's sentence above it, because a `409` means
          // the status this card showed is no longer the order's status.
          decision.mutate({ action, id }, { onSuccess: () => {
            setPending(null)
            setDone(action)
          } })
        }
      }}
    >
      {cardError && view === null ? (
        <ErrorState topRule={false} message={cardError} onRetry={card.refetch} />
      ) : null}

      {view === null && !cardError ? <CardSkeleton /> : null}

      {view ? <CardBody view={view} /> : null}
    </ConfirmDialog>
  )
}

/**
 * The order, in the order a manager reads it: what state it is in, when it was made, who is buying
 * and where the parcel goes, and what is inside. Every value is the order's own snapshot — a product
 * renamed after the order does not appear here under its new name, and an address the buyer has
 * since edited appears here as it was on the day of the order.
 */
function CardBody({ view }: { view: OrderCardView }) {
  const missing = strings.admin.table.notSpecified

  return (
    <div className="mt-5 flex flex-col gap-6">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className={fieldLabelClass}>{labels.status}</dt>
          {/* The shared label module: the manager and the customer standing in front of the same
              order read the same words, and a value the frontend has never met is spelled out in a
              neutral sentence instead of hidden. */}
          <dd className="mt-1">{orderStatusLabel(view.status)}</dd>
        </div>
        <div>
          <dt className={fieldLabelClass}>{labels.total}</dt>
          <dd className="mt-1">
            <Price value={view.totalAmount} className="text-lg" />
          </dd>
        </div>
        <div>
          <dt className={fieldLabelClass}>{labels.createdAt}</dt>
          <dd className="mt-1 tabular-nums">{formatDateTime(view.createdAt) || missing}</dd>
        </div>
        {/* The card prints both dates the contract has (`createdAt`, `expiresAt`); the list prints the
            deadline only for an order still waiting for payment. A date the order never had stays «—». */}
        <div>
          <dt className={fieldLabelClass}>{labels.expiresAt}</dt>
          <dd className="mt-1 tabular-nums">{formatDateTime(view.expiresAt) || missing}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className={fieldLabelClass}>{details.buyer}</dt>
          {/* A UUID, present for a support call and nowhere else. `break-anywhere` so a 36-character
              id cannot widen a column of its own on a phone. */}
          <dd className="mt-1 [overflow-wrap:anywhere]">{view.buyerId ?? missing}</dd>
        </div>
      </dl>

      <section aria-labelledby="order-delivery">
        <h3 id="order-delivery" className="font-serif text-lg">
          {details.delivery}
        </h3>
        {view.delivery === null ? (
          <p className="mt-2 text-muted">{missing}</p>
        ) : (
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <div>
              <dt className={fieldLabelClass}>{details.recipient}</dt>
              <dd className="mt-1">{view.delivery.recipientName ?? missing}</dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>{details.phone}</dt>
              <dd className="mt-1 tabular-nums">{view.delivery.recipientPhone ?? missing}</dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>{details.city}</dt>
              <dd className="mt-1">{view.delivery.city ?? missing}</dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>{details.address}</dt>
              <dd className="mt-1 [overflow-wrap:anywhere]">{view.delivery.address ?? missing}</dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="order-items">
        <h3 id="order-items" className="font-serif text-lg">
          {details.items}
        </h3>
        {view.lines.length === 0 ? (
          // An order without a single line is not a thing the backend sends; the mark says "nothing
          // here" in the same voice as an empty table cell, instead of a storefront's «ничего не
          // найдено», which would promise a search that was never run.
          <p className="mt-2 text-muted">{strings.admin.table.notSpecified}</p>
        ) : (
          <ul className="mt-2 flex flex-col">
            {view.lines.map((line, index) => (
              <li
                key={line.sku ?? `line-${index}`}
                className="border-b border-sand py-3 first:pt-0 last:border-b-0"
              >
                <OrderLine line={line} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/**
 * One position of the order.
 *
 * A list of blocks and not a six-column table: the panel is 672 px wide and a phone gives it 343,
 * where an items table would need a second scroll region inside a dialog that already scrolls. Name,
 * then the three identifiers the contract carries (SKU, volume, `productId`), then the money — the
 * order the requirements list, in one reading order per line.
 */
function OrderLine({ line }: { line: OrderCardLine }) {
  const missing = strings.admin.table.notSpecified
  const volume = line.volumeMl === null ? missing : details.volume.replace('{ml}', String(line.volumeMl))

  return (
    <>
      <p className="font-medium">{line.name ?? missing}</p>
      <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">
        {/* Each identifier in its own element: a manager reads the SKU out of this line and copies it
            into the stock panel, so it has to be one selectable thing, not a fragment of a sentence. */}
        <span>{details.item.sku} </span>
        <span className="text-ink">{line.sku ?? missing}</span>
        {' · '}
        <span>{volume}</span>
      </p>
      {/* The product's own code on a line of its own (owner request, 2026-12-04): it is a thirty-six
          character identifier, and sharing a line with the article made both impossible to select or
          to tell apart at a glance. */}
      <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">
        <span>{details.item.productId} </span>
        <span className="text-ink">{line.productId ?? missing}</span>
      </p>
      <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-1">
        <div className="flex items-baseline gap-2">
          <dt className={`shrink-0 ${fieldLabelClass}`}>{details.item.price}</dt>
          <dd>
            <Price value={line.unitPrice} />
          </dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className={`shrink-0 ${fieldLabelClass}`}>{details.item.quantity}</dt>
          <dd className="tabular-nums">{line.quantity ?? missing}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className={`shrink-0 ${fieldLabelClass}`}>{details.item.total}</dt>
          <dd>
            <Price value={line.lineTotal} />
          </dd>
        </div>
      </dl>
    </>
  )
}

/** The shape of the card while it is read, so the panel does not grow when the order arrives. */
function CardSkeleton() {
  return (
    <>
      <p role="status" className="mt-5 text-sm text-muted">
        {details.loading}
      </p>
      <div className="mt-4 flex flex-col gap-4" aria-hidden="true">
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-16 w-full" />
      </div>
    </>
  )
}
