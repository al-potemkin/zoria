import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/order-service'
import { toWireQuery, type OrderFilters } from '@/features/admin/orders/filters'

/**
 * Types for the orders panel (`ORDER_MANAGER`), **read from `order-service.json`** — one endpoint
 * each. The `manage` prefix is a path inside order-service, not another service: the customer
 * endpoints of the same file (`GET /api/order/{id}`) stay untouched here, so a page of one role
 * cannot reach the data of the other through a shared function.
 */
export type OrderDto = components['schemas']['OrderResponse']
export type OrderSummaryDto = components['schemas']['OrderSummaryResponse']

/**
 * **Q23, unresolved with the backend and decided against the snapshot.**
 * `GET /api/order/manage` documents its `200` as a bare `OrderResponse` — one order, no list —
 * while the same snapshot declares `PageResponseOrderSummaryResponse` (the page wrapper every
 * other list in this project returns) and uses it at `GET /api/order/my`. It cannot be both: a
 * paginated list of summaries is not one order. The owner confirmed in chat on 2026-12-02 that
 * the list **is** `PageResponseOrderSummaryResponse` and asked for the wrapper to be typed by
 * hand, so the mismatch is not hidden behind an `any`.
 *
 * Typing it is not a guess at the shape: this alias is the generated `PageResponseOrderSummaryResponse`
 * and nothing else, so no field is invented. What the snapshot does not say — and what the tests
 * of this panel therefore do not rely on beyond the wrapper — is the exact `content` element
 * order or whether `page`/`size` echo the request. When the path in the snapshot names the
 * wrapper, this alias and the note go away and the generated name is imported directly.
 */
export type OrderPageDto = components['schemas']['PageResponseOrderSummaryResponse']

/**
 * The orders panel reads the paged list, `size` capped at the **50** of the contract (the same
 * ceiling the catalogue and the stock list use, so one page of the management never asks the
 * gateway for a whole table).
 */
export function fetchOrderPage(filters: OrderFilters, signal?: AbortSignal): Promise<OrderPageDto> {
  return apiRequest<OrderPageDto>('/api/order/manage', { query: toWireQuery(filters), signal })
}

/** One order: the snapshot the panel shows — `delivery` and `items` are in the response. */
export async function fetchManageOrder(id: string, signal?: AbortSignal): Promise<OrderDto> {
  return apiRequest<OrderDto>(`/api/order/manage/${encodeURIComponent(id)}`, { signal })
}

/**
 * The three state transitions of the panel.
 *
 * None of them takes a body and none of them takes an amount: the manager ships an order and
 * decides a return, the backend decides what the status becomes and what the money does — see
 * §2.2 of `docs/backend/api-contracts.md`. The `409` of each is normalised by `lib/api.ts` with
 * the **operation** passed in, because the three conflicts answer different questions and the
 * endpoint's own message is one of the texts `docs/requirements/admin-panel-requirements.md`
 * lists; `traceId` stays on the `AppError` for the support code.
 *
 * All three answer `200` with the order, but the project rule is that a response body is a claim
 * and the types say every field is optional, so the return is `OrderDto | undefined`: `undefined`
 * means "the gateway confirmed it and told us nothing", and the caller re-reads instead of
 * imagining the new status.
 */
export function shipOrder(id: string): Promise<OrderDto | undefined> {
  return apiRequest<OrderDto>(`/api/order/manage/${encodeURIComponent(id)}/ship`, {
    method: 'POST',
    conflict: 'ship',
  })
}

export function confirmReturn(id: string): Promise<OrderDto | undefined> {
  return apiRequest<OrderDto>(`/api/order/manage/${encodeURIComponent(id)}/return/confirm`, {
    method: 'POST',
    conflict: 'returnConfirm',
  })
}

export function rejectReturn(id: string): Promise<OrderDto | undefined> {
  return apiRequest<OrderDto>(`/api/order/manage/${encodeURIComponent(id)}/return/reject`, {
    method: 'POST',
    conflict: 'returnReject',
  })
}
