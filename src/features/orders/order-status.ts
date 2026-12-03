import { strings } from '@/lib/strings'

/**
 * What an order status means on screen — the one module that says so (requirements §1).
 *
 * The eight values below are the `status` enum of `OrderResponse` in
 * `docs/backend/openapi/order-service.json`, listed here so TypeScript checks the label map
 * against them: a status added to the spec without a label stops compiling. A status this
 * frontend has never met is still **rendered** — a neutral «Статус: {raw}» — rather than
 * hidden or guessed, because the backend is authoritative and eventually consistent (Kafka),
 * so a value can arrive here before this file knows about it.
 *
 * The lower half is the UI-hint map: which actions the cabinet *offers*. It is a hint only.
 * The backend owns the state machine and answers `409` when an action is not allowed, so a
 * hint never claims the action will succeed (AGENTS.md §7).
 */

/** Exactly the `status` enum of `OrderResponse`, in the order the spec lists it. */
export const orderStatusValues = [
  'AWAITING_PAYMENT',
  'PAID',
  'SHIPPED',
  'RETURN_REQUESTED',
  'RETURN_REJECTED',
  'RETURNED',
  'CANCELLED',
  'EXPIRED',
] as const

export type OrderStatusValue = (typeof orderStatusValues)[number]

const labels: Record<OrderStatusValue, string> = {
  AWAITING_PAYMENT: strings.order.status.AWAITING_PAYMENT,
  PAID: strings.order.status.PAID,
  SHIPPED: strings.order.status.SHIPPED,
  RETURN_REQUESTED: strings.order.status.RETURN_REQUESTED,
  RETURN_REJECTED: strings.order.status.RETURN_REJECTED,
  RETURNED: strings.order.status.RETURNED,
  CANCELLED: strings.order.status.CANCELLED,
  EXPIRED: strings.order.status.EXPIRED,
}

/** What a customer may be offered for an order in a given status. */
export type OrderAction = 'cancel' | 'return'

/**
 * Owner-confirmed hints: cancel only while the order still waits for payment; return once it
 * is paid or on its way. Nothing is offered for the rest, and nothing for an unknown status
 * either — the backend keeps the last word (`409` on both actions). `RETURN_REJECTED` is a
 * terminal status the customer is told about but can act on no further (owner,
 * `admin-panel-requirements.md`: “view only (terminal status)”).
 */
const actionsByStatus: Partial<Record<OrderStatusValue, readonly OrderAction[]>> = {
  AWAITING_PAYMENT: ['cancel'],
  PAID: ['return'],
  SHIPPED: ['return'],
}

export function isOrderStatus(value: unknown): value is OrderStatusValue {
  return typeof value === 'string' && Object.hasOwn(labels, value)
}

/** The Russian label; an unknown value keeps its own spelling inside a neutral sentence. */
export function orderStatusLabel(value: string | null | undefined): string {
  if (isOrderStatus(value)) return labels[value]
  if (value === null || value === undefined || value === '') return strings.common.notSpecified
  return strings.order.unknownStatus.replace('{status}', value)
}

/**
 * The actions this status may offer, in display order.
 *
 * **Customer** actions. The management panel has its own map just below — a manager and a
 * customer can stand in front of the same `PAID` order and be allowed different things, so the
 * two lists are not one list with a role argument.
 */
export function orderActions(value: string | null | undefined): readonly OrderAction[] {
  return isOrderStatus(value) ? (actionsByStatus[value] ?? []) : []
}

/** What the orders panel (F10c) may offer a manager for one status. */
export type ManagerOrderAction = 'ship' | 'confirmReturn' | 'rejectReturn'

/**
 * The manager's half of the table, from `admin-panel-requirements.md`: ship a paid order, decide
 * a return request. Nothing else — contents, prices and the address of an order are not editable
 * anywhere, and every other status is "view only", `RETURN_REJECTED` included (the document calls
 * it terminal). An unknown status offers nothing for the same reason it offers nothing to a
 * customer: this map is a hint about the backend's state machine, never a claim about it, and the
 * `409` of all three operations says in words that the status was not the one the button expected.
 */
const managerActionsByStatus: Partial<Record<OrderStatusValue, readonly ManagerOrderAction[]>> = {
  PAID: ['ship'],
  RETURN_REQUESTED: ['confirmReturn', 'rejectReturn'],
}

/** The actions this status may offer a manager, in display order. */
export function managerActions(value: string | null | undefined): readonly ManagerOrderAction[] {
  return isOrderStatus(value) ? (managerActionsByStatus[value] ?? []) : []
}

/**
 * The only status worth polling: here the order can still change on its own. Every other
 * status is a fact about the past, so re-reading it answers the same question (the refresh
 * strategy lives in `queries.ts`).
 */
export function isAwaitingPayment(value: string | null | undefined): boolean {
  return value === 'AWAITING_PAYMENT'
}
