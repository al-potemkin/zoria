import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { defaultFilters, parseProductFilters, writeProductFilters, type ProductFilters } from './filters'

/**
 * The table state of the products panel lives in the URL — the contract the catalogue, the warehouse
 * panel and the orders panel all keep: a link can be pasted into a second tab, the back button walks
 * out of a page the manager walked into, and a reload does not lose the row they were looking for.
 *
 * Changing the page size returns to page 1: a list of 100 rows numbered from page 4 would be an empty
 * table with a pager under it.
 */
export function useProductFilters() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => parseProductFilters(searchParams), [searchParams])

  const update = useCallback(
    (patch: Partial<ProductFilters>) => {
      const next: ProductFilters = { ...filters, ...patch }
      if (!('page' in patch)) next.page = defaultFilters.page
      setSearchParams(writeProductFilters(next))
    },
    [filters, setSearchParams],
  )

  return { filters, update }
}
