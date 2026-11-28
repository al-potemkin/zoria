import type { OrderDto, OrderItemDto, OrderListDto, OrderSummaryDto } from '@/features/orders/api'

/**
 * DTO → view model (AGENTS.md §5): the page renders this, never the wire shape.
 *
 * `OrderResponse` is the order's **own snapshot** — what was bought, at what price, to which
 * address, at the moment of ordering. It is rendered as it is: the catalogue is never asked
 * what the perfume is called today, and the saved address is never asked what it says today
 * (AGENTS.md §7). The spec marks every field optional, so the collapse to "nothing here"
 * happens once, here, instead of in the markup.
 */
export type OrderItemView = {
  sku: string
  /** `productName` from the snapshot, not the current catalogue name. */
  name: string
  volumeMl: number | null
  unitPrice: number | null
  quantity: number | null
  lineTotal: number | null
}

export type OrderDeliveryView = {
  recipientName: string
  recipientPhone: string
  city: string
  address: string
}

export type OrderView = {
  id: string
  /** The raw status as the backend sent it; `order-status.ts` decides how it is said. */
  status: string | null
  totalAmount: number | null
  createdAt: string | null
  /** Payment deadline; only meaningful while the order is unpaid. */
  expiresAt: string | null
  items: OrderItemView[]
  delivery: OrderDeliveryView | null
}

export type OrderSummaryView = {
  id: string
  status: string | null
  totalAmount: number | null
  createdAt: string | null
}

export type OrderListView = {
  orders: OrderSummaryView[]
  /** Reported by the gateway; a page number we did not ask for is shown as it came back. */
  page: number
  size: number
  totalElements: number
  totalPages: number
}

const text = (value: string | undefined): string => value ?? ''
const amount = (value: number | undefined): number | null => (typeof value === 'number' ? value : null)
/** A missing status is not «не указано» to the status module: it is no status at all. */
const status = (value: string | undefined): string | null => value ?? null

function toItem(item: OrderItemDto): OrderItemView {
  return {
    sku: text(item.sku),
    name: text(item.productName),
    volumeMl: amount(item.volumeMl),
    unitPrice: amount(item.unitPrice),
    quantity: amount(item.quantity),
    lineTotal: amount(item.lineTotal),
  }
}

export function toOrderView(dto: OrderDto): OrderView {
  const delivery = dto.delivery

  return {
    id: text(dto.id),
    status: status(dto.status),
    totalAmount: amount(dto.totalAmount),
    createdAt: dto.createdAt ?? null,
    expiresAt: dto.expiresAt ?? null,
    items: (dto.items ?? []).map(toItem),
    delivery: delivery
      ? {
          recipientName: text(delivery.recipientName),
          recipientPhone: text(delivery.recipientPhone),
          city: text(delivery.city),
          address: text(delivery.address),
        }
      : null,
  }
}

export function toOrderSummaryView(dto: OrderSummaryDto): OrderSummaryView {
  return {
    id: text(dto.id),
    status: status(dto.status),
    totalAmount: amount(dto.totalAmount),
    createdAt: dto.createdAt ?? null,
  }
}

/**
 * An order without an `id` cannot be opened, so the row is skipped rather than rendered as a
 * dead link — the same rule the catalogue tiles follow.
 */
export function toOrderListView(dto: OrderListDto): OrderListView {
  return {
    orders: (dto.content ?? []).map(toOrderSummaryView).filter((order) => order.id !== ''),
    page: dto.page ?? 0,
    size: dto.size ?? 0,
    totalElements: dto.totalElements ?? 0,
    totalPages: dto.totalPages ?? 0,
  }
}
