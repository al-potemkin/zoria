import { apiRequest } from '@/lib/api'
import type { OrderDto } from '@/features/orders/api'
import type { components } from '@/types/api/order-service'

/**
 * DTO types generated from `docs/backend/openapi/order-service.json`
 * (`#/$defs/OrderRequest` becomes `CreateOrderRequest` in the generated file).
 */
export type OrderItemRequestDto = components['schemas']['OrderItemRequest']
export type DeliveryRequestDto = components['schemas']['DeliveryRequest']
export type OrderRequestDto = components['schemas']['CreateOrderRequest']

/**
 * `POST /api/order` — order-service, protected.
 *
 * The gateway requires an `Idempotency-Key` on this call (docs/backend/api-contracts.md):
 * the same key repeats the same request instead of creating a second order, so a retry
 * after a lost response is safe. A `409` here means the stock was not enough.
 */
export function createOrder(
  payload: OrderRequestDto,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<OrderDto> {
  return apiRequest<OrderDto>('/api/order', {
    method: 'POST',
    body: payload,
    headers: { 'Idempotency-Key': idempotencyKey },
    conflict: 'stock',
    signal,
  })
}
