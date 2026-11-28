import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query'
import { fetchFacets, fetchProductPage } from '@/features/catalogue/api'
import {
  PAGE_SIZE,
  toApiQuery,
  type CatalogueFilters,
  type CatalogueQueryDto,
} from '@/features/catalogue/filters'

/**
 * Query keys for the product domain, in one factory (no string literals elsewhere): the
 * prefixes make later invalidation precise — e.g. `productKeys.all` after a price change.
 */
export const productKeys = {
  all: ['products'] as const,
  lists: () => [...productKeys.all, 'list'] as const,
  list: (query: CatalogueQueryDto) => [...productKeys.lists(), query] as const,
  facets: (query: CatalogueQueryDto) => [...productKeys.all, 'facets', query] as const,
  detail: () => [...productKeys.all, 'detail'] as const,
}

/**
 * `keepPreviousData` keeps the current grid while the next page or a filter change loads:
 * the tiles are replaced in place instead of collapsing into skeletons and back.
 */
export function productPageOptions(filters: CatalogueFilters, size = PAGE_SIZE) {
  const query = toApiQuery(filters, size)
  return queryOptions({
    queryKey: productKeys.list(query),
    queryFn: ({ signal }) => fetchProductPage(query, signal),
    placeholderData: keepPreviousData,
  })
}

/** Facets for the current selection — counts come from the backend and are never recomputed. */
export function facetsOptions(filters: CatalogueFilters) {
  const query = toApiQuery(filters)
  return queryOptions({
    queryKey: productKeys.facets(query),
    queryFn: ({ signal }) => fetchFacets(query, signal),
    placeholderData: keepPreviousData,
  })
}

export function useProductPage(filters: CatalogueFilters, size = PAGE_SIZE) {
  return useQuery(productPageOptions(filters, size))
}

export function useFacets(filters: CatalogueFilters) {
  return useQuery(facetsOptions(filters))
}
