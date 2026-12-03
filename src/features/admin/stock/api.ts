import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/inventory-service'
import { toWireQuery, type StockFilters } from '@/features/admin/stock/filters'

/**
 * The three calls of the warehouse panel (requirements, "Stock Panel"). Everything else the
 * service exposes lives under `/internal/**` and is never reachable from a browser
 * (AGENTS.md §3).
 *
 * `INVENTORY_MANAGER` is what the gateway checks on each of them; a `403` here is a real
 * answer, not a UI state, and the panel shows it instead of hiding the button's consequences.
 *
 * The DTOs are the generated types of `docs/backend/openapi/inventory-service.json`
 * (`npm run api:op -- "/api/inventory/stock"`). The spec marks every field optional, so
 * nothing here assumes a field is present.
 */
export type StockItemDto = components['schemas']['StockItemResponse']
export type StockPageDto = components['schemas']['PageResponseStockItemResponse']

/** A path segment that came from a table row, so it is escaped before it goes into the URL. */
const stockPath = (sku: string): string => `/api/inventory/stock/${encodeURIComponent(sku)}`

/** `page` becomes 0-based and the empty filter disappears — see `filters.ts`. */
export function fetchStockPage(filters: StockFilters, signal?: AbortSignal): Promise<StockPageDto> {
  return apiRequest<StockPageDto>('/api/inventory/stock', { query: toWireQuery(filters), signal })
}

/**
 * A receipt: `quantity` is *added* to `onHand`. No `conflict` — the snapshot documents `400`
 * and `404` only, so a `409` here would be an unexpected answer and gets the generic text.
 */
export function receiveStock(sku: string, quantity: number): Promise<StockItemDto> {
  return apiRequest<StockItemDto>(`${stockPath(sku)}/receipts`, { method: 'POST', body: { quantity } })
}

/**
 * A stocktake: `onHand` *replaces* the current value. `conflict: 'onHand'` is the one `409`
 * this operation has (“below the reserved quantity”) and the only place its Russian text is
 * chosen (`lib/errors.ts`).
 */
export function setStockOnHand(sku: string, onHand: number): Promise<StockItemDto> {
  return apiRequest<StockItemDto>(`${stockPath(sku)}/on-hand`, {
    method: 'PUT',
    body: { onHand },
    conflict: 'onHand',
  })
}
