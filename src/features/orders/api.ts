import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/order-service'

/**
 * The reads and writes of the order-service a customer is allowed to make (AGENTS.md §3).
 * The management endpoints (`/api/order/manage/**`) are deliberately absent from this module,
 * so nothing in the storefront can reach them by accident — they belong to the ORDER_MANAGER
 * dashboard of phase F10.
 *
 * The DTOs are the generated types of `docs/backend/openapi/order-service.json`. The spec
 * marks every field optional, so `mappers.ts` treats each one as possibly missing; nothing
 * here invents a field, a status or a query parameter.
 */
export type OrderDto = components['schemas']['OrderResponse']
export type OrderItemDto = NonNullable<OrderDto['items']>[number]
export type OrderDeliveryDto = NonNullable<OrderDto['delivery']>
export type OrderSummaryDto = components['schemas']['OrderSummaryResponse']
export type OrderListDto = components['schemas']['PageResponseOrderSummaryResponse']

/** `orderId` comes from a URL, so it is escaped before it becomes a path segment. */
const orderPath = (orderId: string): string => `/api/order/${encodeURIComponent(orderId)}`

export function fetchOrder(orderId: string, signal?: AbortSignal): Promise<OrderDto> {
  return apiRequest<OrderDto>(orderPath(orderId), { signal })
}

/**
 * The customer's own order history, newest first (`createdAt` is a `@SortDefault`). `page` is
 * 0-based, `size` is 1–50; the requirements fix it at 20.
 */
export function fetchOrders(
  page: number,
  size: number,
  signal?: AbortSignal,
): Promise<OrderListDto> {
  return apiRequest<OrderListDto>('/api/order', { query: { page, size }, signal })
}

/**
 * Both actions answer with the whole order in its new state, which is what replaces the cache.
 * The `conflict` only chooses which Russian sentence `409` gets — the backend decides whether
 * the action is allowed (AGENTS.md §7).
 */
export function cancelOrder(orderId: string): Promise<OrderDto> {
  return apiRequest<OrderDto>(`${orderPath(orderId)}/cancel`, { method: 'POST', conflict: 'cancel' })
}

export function requestReturn(orderId: string): Promise<OrderDto> {
  return apiRequest<OrderDto>(`${orderPath(orderId)}/return`, { method: 'POST', conflict: 'return' })
}

/**
 * «Оплатить (тест)» — the payment stub (owner-approved, dev builds only). It publishes a
 * payment event and answers `202` with no body, so the caller must re-read the order to see
 * what happened. The path is `/api/order/dev/{orderId}/payment`; the spec names the parameter
 * `id` while the template says `{orderId}` (a known snapshot quirk, Q18-like) — the template is
 * what the gateway routes on. The component that calls this renders only when
 * `import.meta.env.DEV` is true, so the button cannot reach a production build.
 */
export function simulatePayment(orderId: string): Promise<void> {
  return apiRequest<void>(`/api/order/dev/${encodeURIComponent(orderId)}/payment`, {
    method: 'POST',
    query: { success: true },
  }).then(() => undefined)
}
