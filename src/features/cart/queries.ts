import { useMemo } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useCartStore } from '@/features/cart/cart-store'
import { summarizeCart, toCartLineViews, type ProductRefreshResult } from '@/features/cart/mappers'
import { productDetailOptions } from '@/features/product-details/queries'
import type { ProductDetailDto } from '@/features/product-details/api'
import { toAppError } from '@/lib/errors'

/**
 * Lines are refreshed with `GET /api/products/{productId}` — one request per distinct
 * product in the cart, never per SKU (no such endpoint exists) and never a batch the
 * gateway does not offer. Results stay in TanStack Query: the cart store keeps the user's
 * intent, the server keeps the truth (AGENTS.md §5 — no server data mirrored into Zustand).
 */
function resultOf(
  query: Pick<UseQueryResult<ProductDetailDto>, 'isPending' | 'isError' | 'error' | 'data'>,
): ProductRefreshResult {
  if (query.isPending) return { status: 'pending' }
  if (query.isError) {
    // A `404` says the product is gone; anything else says we could not find out. Both
    // keep the line and mark it, neither deletes it.
    return { status: 'error', notFound: toAppError(query.error).status === 404 }
  }
  return { status: 'loaded', product: query.data }
}

/**
 * Cart lines with their fresh server state, ready to render. `refresh()` is what F7 must
 * await before submitting the order, so the payload reflects the latest price and stock.
 */
export function useCartLines() {
  const lines = useCartStore((state) => state.lines)
  const productIds = useMemo(() => [...new Set(lines.map((line) => line.productId))], [lines])

  const queries = useQueries({ queries: productIds.map(productDetailOptions) })

  const results = useMemo(() => {
    const map = new Map<string, ProductRefreshResult>()
    productIds.forEach((productId, index) => map.set(productId, resultOf(queries[index])))
    return map
  }, [productIds, queries])

  const views = useMemo(() => toCartLineViews(lines, results), [lines, results])
  const summary = useMemo(() => summarizeCart(views), [views])

  // Deliberately not memoised: it must always refetch the *current* set of queries, and it
  // is called from an event handler (checkout), not rendered as a prop.
  const refresh = (): Promise<void> =>
    Promise.all(queries.map((query) => query.refetch())).then(() => undefined)

  return {
    views,
    summary,
    /** Something is still in flight — the total is an estimate while it is true. */
    isRefreshing: queries.some((query) => query.isFetching),
    refresh,
  }
}
