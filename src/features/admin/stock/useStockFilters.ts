import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  defaultFilters,
  parseStockFilters,
  writeStockFilters,
  type StockFilters,
} from '@/features/admin/stock/filters'

/**
 * Reading and writing the table state of the warehouse panel through the URL.
 *
 * Any change other than paging returns to page 1 — a new `productId` must not leave the
 * manager on page 4 of a result that has two rows. Every change navigates (not `replace`), so
 * the back button walks through filter changes the way the catalogue's does.
 */
export function useStockFilters() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => parseStockFilters(searchParams), [searchParams])

  const update = useCallback(
    (patch: Partial<StockFilters>) => {
      const next: StockFilters = { ...filters, ...patch }
      if (!('page' in patch)) next.page = defaultFilters.page
      setSearchParams(writeStockFilters(next))
    },
    [filters, setSearchParams],
  )

  /** Back to the whole table. The chosen page size stays: it is how the manager likes to read. */
  const clearFilter = useCallback(() => update({ productId: undefined }), [update])

  const hasFilter = filters.productId !== undefined

  return { filters, update, clearFilter, hasFilter }
}
