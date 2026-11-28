import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  defaultFilters,
  parseFilters,
  writeFilters,
  type CatalogueFilters,
} from '@/features/catalogue/filters'

/**
 * The URL is the state. Every change navigates (not `replace`), so the back button walks
 * through filter changes as a person expects. Any change other than paging returns to
 * page 1 — a new selection never leaves the user on page 4 of an empty result.
 */
export function useCatalogueFilters() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => parseFilters(searchParams), [searchParams])

  const update = useCallback(
    (patch: Partial<CatalogueFilters>) => {
      const next: CatalogueFilters = { ...filters, ...patch }
      if (!('page' in patch)) next.page = defaultFilters.page
      setSearchParams(writeFilters(next))
    },
    [filters, setSearchParams],
  )

  const toggle = useCallback(
    <K extends 'brand' | 'gender' | 'scent' | 'volume'>(key: K, value: CatalogueFilters[K][number]) => {
      const current = filters[key] as Array<typeof value>
      const nextValues = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
      update({ [key]: nextValues } as Partial<CatalogueFilters>)
    },
    [filters, update],
  )

  const reset = useCallback(() => setSearchParams(new URLSearchParams()), [setSearchParams])

  const hasFilters = useMemo(
    () => writeFilters(filters).toString() !== '',
    [filters],
  )

  return { filters, update, toggle, reset, hasFilters }
}
