import type { OrderDto, OrderPageDto, OrderSummaryDto } from '@/features/admin/orders/api'

/**
 * The backend's DTOs stop here. What the pages render are the view models below, because the two
 * responses of this panel are not the same shape (a list row is a summary, the card is a full
 * order) and a table that reached into `dto.delivery?.city` would break the moment the gateway
 * changed a name — see AGENTS.md §5.
 */

/** One row of the list. A summary answer has no delivery and no items, so a row cannot show either. */
export type OrderRow = {
  id: string
  /**
   * The order number as the column prints it.
   *
   * The document asks for a "short `id`" and does not say how short; eight leading characters of a
   * UUID is this project's answer — unique enough to tell two orders apart on one screen, short
   * enough not to push the status column, and printed next to its full value in the card, which is
   * where a manager reads or copies an id.
   */
  number: string
  createdAt: string | null
  /**
   * The status **as it came**, never a guess. `orderLabel()` prints it known or unknown; a mapper
   * that normalised it would destroy the one signal that the backend invented a value.
   */
  status: string | null
  totalAmount: number | null
  /**
   * The payment deadline, and only where a deadline still means something: an order **waiting for
   * payment**. Every other status — paid, shipped, cancelled, expired — had its deadline and is
   * not a queue the manager should be pressing time on.
   */
  expiresAt: string | null
}

export type OrderTableView = {
  rows: OrderRow[]
  /** The page the backend says it returned, 0-based, as the request was 0-based. */
  page: number | null
  size: number | null
  totalElements: number | null
  totalPages: number | null
}

export type OrderCardLine = {
  productId: string | null
  sku: string | null
  name: string | null
  volumeMl: number | null
  unitPrice: number | null
  quantity: number | null
  lineTotal: number | null
}

/** The delivery block of the card. Empty strings and absences stay absent — nothing is invented. */
export type OrderCardDelivery = {
  recipientName: string | null
  recipientPhone: string | null
  city: string | null
  address: string | null
}

/** The card: everything the one-order answer holds, in the order the panel reads it. */
export type OrderCardView = {
  id: string
  status: string | null
  createdAt: string | null
  expiresAt: string | null
  totalAmount: number | null
  buyerId: string | null
  delivery: OrderCardDelivery | null
  lines: OrderCardLine[]
}

/** The eight characters the list prints. See `OrderRow.number`. */
export function orderNumber(id: string): string {
  return id.slice(0, 8)
}

function text(value: string | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function count(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function toRow(dto: OrderSummaryDto): OrderRow {
  const status = text(dto.status)

  return {
    id: dto.id ?? '',
    number: dto.id ? orderNumber(dto.id) : '',
    createdAt: text(dto.createdAt),
    status,
    totalAmount: count(dto.totalAmount),
    expiresAt: status === 'AWAITING_PAYMENT' ? text(dto.expiresAt) : null,
  }
}

/**
 * The wrapper of Q23 is read defensively, exactly like the stock page: a `content` the gateway did
 * not send is an empty list, not a crash, and the pager keeps its «нет данных».
 */
export function toTableView(page: OrderPageDto | undefined): OrderTableView {
  const content = Array.isArray(page?.content) ? page.content : []

  return {
    rows: content.map(toRow),
    page: count(page?.page),
    size: count(page?.size),
    totalElements: count(page?.totalElements),
    totalPages: count(page?.totalPages),
  }
}

function toLine(dto: NonNullable<OrderDto['items']>[number]): OrderCardLine {
  return {
    productId: text(dto.productId),
    sku: text(dto.sku),
    // The snapshot calls the perfume `productName`; the view model calls it `name` because inside a
    // line of an order there is nothing else it could be.
    name: text(dto.productName),
    volumeMl: count(dto.volumeMl),
    unitPrice: count(dto.unitPrice),
    quantity: count(dto.quantity),
    lineTotal: count(dto.lineTotal),
  }
}

export function toCardView(dto: OrderDto | undefined): OrderCardView | null {
  if (!dto) return null
  const delivery = dto.delivery

  return {
    id: dto.id ?? '',
    status: text(dto.status),
    createdAt: text(dto.createdAt),
    expiresAt: text(dto.expiresAt),
    totalAmount: count(dto.totalAmount),
    buyerId: text(dto.userId),
    delivery: delivery
      ? {
          recipientName: text(delivery.recipientName),
          recipientPhone: text(delivery.recipientPhone),
          city: text(delivery.city),
          address: text(delivery.address),
        }
      : null,
    lines: Array.isArray(dto.items) ? dto.items.map(toLine) : [],
  }
}
