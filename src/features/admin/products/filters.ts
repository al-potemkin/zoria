/**
 * Table state of the products panel: **`page` and `size`, nothing else.**
 *
 * The panel has no filter and no search by decision, not by omission — the requirements ("Products
 * Panel", "Decisions Made") say the list has no «active / hidden» filter, and "General UI" rules out
 * text search and client-side sorting. `GET /api/products` does carry catalogue filters (`brand`,
 * `gender`, `scent`, `volume`, `priceMin/Max`, `inStock`, `sort`), but those are the storefront's
 * facet parameters; sending them here would build a filter the requirements forbid out of a
 * parameter set that was never meant for this screen.
 *
 * `page` is 1-based because it is what the pager prints; `toWireQuery` does the `- 1` the gateway
 * asks for (same rule as the warehouse and the orders panel).
 */

/** `size` of `GET /api/products`: 1–100 ("General UI": at most 100 for stock and products). */
export const PAGE_SIZES = [20, 50, 100] as const
export const MAX_PAGE_SIZE = 100

export type ProductFilters = { page: number; size: number }

export const defaultFilters: ProductFilters = { page: 1, size: 20 }

/** The wire query: 0-based page, `size` inside the contract's own ceiling. */
export function toWireQuery(filters: ProductFilters): { page: number; size: number } {
  return {
    page: Math.max(0, filters.page - 1),
    size: Math.min(Math.max(1, filters.size), MAX_PAGE_SIZE),
  }
}

function toPositiveInt(value: string | null): number | undefined {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

/**
 * A value that is not allowed is ignored rather than corrected: `?size=9999` would make the gateway
 * answer `400`, and a typo in an address bar is not a reason to fail the table.
 */
export function parseProductFilters(search: URLSearchParams): ProductFilters {
  const size = toPositiveInt(search.get('size'))

  return {
    page: toPositiveInt(search.get('page')) ?? defaultFilters.page,
    size: size !== undefined && (PAGE_SIZES as readonly number[]).includes(size)
      ? size
      : defaultFilters.size,
  }
}

/** Defaults are not written, so the URL of the first page stays the panel's own address. */
export function writeProductFilters(filters: ProductFilters): URLSearchParams {
  const search = new URLSearchParams()
  if (filters.page !== defaultFilters.page) search.set('page', String(filters.page))
  if (filters.size !== defaultFilters.size) search.set('size', String(filters.size))
  return search
}
