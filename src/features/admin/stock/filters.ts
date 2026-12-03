/**
 * Table state of the warehouse panel, with the URL as its only source (requirements,
 * "Navigation": page and filters survive a refresh and can be handed over as a link) — the
 * same decision the storefront catalogue made, so there is one way this app keeps state.
 *
 * Everything here is pure: the URL is read into `StockFilters` and written back, and the wire
 * query is produced from it. No React, no fetching.
 *
 * `StockFilters.page` is 1-based because it is what a person reads and what the pager prints;
 * `toWireQuery` does the `- 1` the backend asks for. Nothing else in the feature counts pages.
 */

/** `size` of `GET /api/inventory/stock`: 1–100. Only these three are offered. */
export const PAGE_SIZES = [20, 50, 100] as const
export const MAX_PAGE_SIZE = 100

export type StockFilters = {
  /** The only filter this endpoint has. No search: the requirements ruled it out. */
  productId?: string
  page: number
  size: number
}

export const defaultFilters: StockFilters = { page: 1, size: 20 }

function toPositiveInt(value: string | null): number | undefined {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

/**
 * A value that is not allowed is ignored rather than corrected: `?size=9999` would make the
 * gateway answer `400`, and the table would fail for a typo in an address bar. The defaults are
 * what load instead.
 */
export function parseStockFilters(search: URLSearchParams): StockFilters {
  const productId = search.get('productId')?.trim()
  const size = toPositiveInt(search.get('size'))

  return {
    productId: productId && productId !== '' ? productId : undefined,
    page: toPositiveInt(search.get('page')) ?? defaultFilters.page,
    size: size && (PAGE_SIZES as readonly number[]).includes(size) ? size : defaultFilters.size,
  }
}

/** Defaults are omitted, so a plain `/account/manage/stock` stays clean and shareable. */
export function writeStockFilters(filters: StockFilters): URLSearchParams {
  const search = new URLSearchParams()

  if (filters.productId) search.set('productId', filters.productId)
  if (filters.size !== defaultFilters.size) search.set('size', String(filters.size))
  if (filters.page !== defaultFilters.page) search.set('page', String(filters.page))

  return search
}

/** The exact query of `GET /api/inventory/stock` (`npm run api:op -- "/api/inventory/stock"`). */
export function toWireQuery(filters: StockFilters): { page: number; size: number; productId?: string } {
  return {
    // `size` is additionally clamped to the documented maximum, whatever the URL claimed.
    page: filters.page - 1,
    size: Math.min(filters.size, MAX_PAGE_SIZE),
    productId: filters.productId,
  }
}
