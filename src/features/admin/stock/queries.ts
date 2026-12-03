import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchStockPage,
  receiveStock,
  setStockOnHand,
  type StockItemDto,
} from '@/features/admin/stock/api'
import { toStockRow, toStockView, type StockTableView } from '@/features/admin/stock/mappers'
import type { StockFilters } from '@/features/admin/stock/filters'
import type { StockAction } from '@/features/admin/stock/validators'
import { adminKeys } from '@/features/admin/query-keys'
import { useDelayedReread } from '@/features/admin/useDelayedReread'
import { fetchProductDetail } from '@/features/product-details/api'

/**
 * Server state of the warehouse panel (AGENTS.md §5: TanStack Query owns it, nothing goes into a
 * store). `stockKeys.all` is what the delayed reread after a write invalidates — this table and
 * nothing else.
 */
export const stockKeys = {
  all: [...adminKeys.all, 'stock'] as const,
  list: (filters: StockFilters) => [...stockKeys.all, 'list', filters] as const,
}

export function stockListOptions(filters: StockFilters) {
  return queryOptions({
    queryKey: stockKeys.list(filters),
    // The return type is spelled out: with `placeholderData` in the same object a `.then()` chain
    // leaves TypeScript guessing which of the two it is typing, and `data` comes out a union.
    queryFn: async ({ signal }): Promise<StockTableView> => toStockView(await fetchStockPage(filters, signal)),
    // Paging must not blank the table: the previous page stays under the new one while it loads,
    // and the pager stops the click while a page is already in flight.
    placeholderData: keepPreviousData,
  })
}

export function useStockTable(filters: StockFilters) {
  const query = useQuery(stockListOptions(filters))
  /** One automatic re-read after a write — the reason it exists is in `useDelayedReread`. */
  const scheduleReread = useDelayedReread(stockKeys.all)

  return { ...query, scheduleReread }
}

/**
 * The name of the product a position belongs to. The stock API has no names at all
 * (requirements, "Stock Panel"), so this asks the public catalogue read once per distinct
 * `productId` on the page — the only endpoint the contract offers.
 *
 * Failing here is normal and must stay invisible: a hidden product answers `404` to anybody
 * without the `PRODUCT_MANAGER` role, and the requirements say the warehouse manager then simply
 * sees SKU and `productId`, with no error. The cache entry of a product name is short-lived: a
 * rename should reach the table on the next visit, not in a week.
 */
export function productNameOptions(productId: string) {
  return queryOptions({
    queryKey: adminKeys.product(productId),
    queryFn: ({ signal }) => fetchProductDetail(productId, signal),
    staleTime: 60_000,
    retry: false,
  })
}

/**
 * The name for one row, or `null` — which is also what an empty `productId` and every failed
 * read return. There is deliberately no error and no spinner here: while the read is on its way
 * or has not been allowed, the cell shows the `productId`, which is what it shows for a hidden
 * product forever. A row that flashed a spinner and then said the same thing would only twitch.
 */
export function useProductName(productId: string): string | null {
  const query = useQuery({
    ...productNameOptions(productId),
    enabled: productId !== '',
    select: (product) => product.name ?? null,
  })

  return query.data ?? null
}

export type StockWrite = { action: StockAction; sku: string; value: number }

/**
 * The two writes of the panel, in one hook because they do the same thing to the same cache:
 * the response is the updated position, so the row is replaced from it (requirements: no
 * optimistic updates — the table shows what the backend says, never what we hoped).
 *
 * `filters` is the key of the list being patched. Everything else in the cache under
 * `['admin','stock']` is left alone until the delayed reread, which is the honest answer to
 * Kafka: this request told one service, the others are still catching up.
 */
export function useStockAction(filters: StockFilters) {
  const client = useQueryClient()
  const scheduleReread = useDelayedReread(stockKeys.all)

  return useMutation<StockItemDto, Error, StockWrite>({
    mutationFn: ({ action, sku, value }: StockWrite) =>
      action === 'receive' ? receiveStock(sku, value) : setStockOnHand(sku, value),
    onSuccess: (dto: StockItemDto, { sku }: StockWrite) => {
      client.setQueryData<StockTableView>(stockKeys.list(filters), (cached) =>
        cached
          ? { ...cached, rows: cached.rows.map((row) => (row.sku === sku ? toStockRow(dto) : row)) }
          : cached,
      )
      scheduleReread()
    },
  })
}
