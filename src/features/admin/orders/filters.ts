import { isOrderStatus, type OrderStatusValue } from '@/features/orders/order-status'

/**
 * The page sizes of the orders list. **20 and 50, no 100** — the product and the stock lists print
 * «20 / 50 / 100» and the orders panel prints «20 / 50» because the document says so; `50` is also
 * the `size` ceiling of `GET /api/order/manage`, so the menu could not offer more even if the
 * document asked. A deliberate difference inside one table of the same page is how it reads in the
 * requirements, so it is kept rather than smoothed over.
 */
export const PAGE_SIZES = [20, 50] as const

/** The `size` ceiling of `GET /api/order/manage`. */
export const MAX_PAGE_SIZE = 50

/**
 * The state of the orders list, in this order: `status`, `page`, `size`.
 *
 * The page is **1-based** — every list in this project is 1-based in the URL and in the pager, and
 * the gateway is 0-based. `status` is absent for «Все»: no filter, and the parameter is not sent.
 */
export type OrderFilters = {
  status?: OrderStatusValue
  page: number
  size: number
}

/**
 * What an empty list page holds. `size` 20 because a manager reads an order by its number and its
 * status, and a queue of returns should fit in one screen of rows.
 */
export const defaultFilters: OrderFilters = { page: 1, size: 20 }

/**
 * The filters as the endpoint wants them: the page index is **0-based** in the wire (`page=0` is
 * the first page), the page the manager stands on is 1-based, the number of rows is clamped to the
 * contract's ceiling so a hand-typed `?size=5000` cannot ask for the table, and no status means the
 * parameter is not sent at all (`lib/api.ts` drops an `undefined` rather than sending "undefined").
 */
export function toWireQuery(filters: OrderFilters): {
  page: number
  size: number
  status?: OrderStatusValue
} {
  return {
    page: Math.max(0, filters.page - 1),
    size: Math.min(Math.max(1, filters.size), MAX_PAGE_SIZE),
    status: filters.status,
  }
}

/**
 * Unknown parameters are ignored, never corrected into something the manager did not type.
 *
 * A `status` that is not one of the eight is dropped, not passed to the gateway: the endpoint would
 * answer `400` for a value outside its enum, and a hand-edited URL is not a reason to show an error
 * screen. The same is *not* true of a status inside an order being rendered — an unknown value
 * there is printed as it came, because a status the panel does not know is a fact about the
 * backend, not a typo in the URL.
 */
export function parseFilters(search: URLSearchParams): OrderFilters {
  const rawPage = Number(search.get('page'))
  const rawSize = Number(search.get('size'))
  const rawStatus = search.get('status')

  return {
    status: rawStatus !== null && isOrderStatus(rawStatus) ? rawStatus : undefined,
    page: Number.isInteger(rawPage) && rawPage > 0 ? rawPage : defaultFilters.page,
    size: PAGE_SIZES.includes(rawSize as (typeof PAGE_SIZES)[number])
      ? rawSize
      : defaultFilters.size,
  }
}

/** The filters as they live in the URL. Same rule as the other lists: defaults are not written. */
export function writeOrderFilters(filters: OrderFilters): URLSearchParams {
  const search = new URLSearchParams()
  if (filters.status) search.set('status', filters.status)
  if (filters.page !== 1) search.set('page', String(filters.page))
  if (filters.size !== defaultFilters.size) search.set('size', String(filters.size))
  return search
}
