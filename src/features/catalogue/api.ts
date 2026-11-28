import { apiRequest, type QueryValue } from '@/lib/api'
import type { CatalogueQueryDto, FacetsDto, ProductPageDto } from '@/features/catalogue/filters'

/**
 * The two public catalogue endpoints (both are token-optional in the spec, so they work
 * anonymously and never force a sign-in). Filters are sent exactly as the contract names
 * them; arrays are sent repeated (`brand=A&brand=B`).
 */
export function fetchProductPage(query: CatalogueQueryDto, signal?: AbortSignal): Promise<ProductPageDto> {
  return apiRequest<ProductPageDto>('/api/products', {
    query: toQueryParams(query),
    signal,
  })
}

/** Facets are requested with the current selection; the backend excludes each facet's own filter. */
export function fetchFacets(query: CatalogueQueryDto, signal?: AbortSignal): Promise<FacetsDto> {
  return apiRequest<FacetsDto>('/api/products/filters', {
    query: toQueryParams(query),
    signal,
  })
}

/** Drops the keys the user has not chosen, so the URL of the request stays minimal. */
function toQueryParams(query: CatalogueQueryDto): Record<string, QueryValue> {
  const params: Record<string, QueryValue> = {}
  if (query.brand?.length) params.brand = query.brand
  if (query.gender?.length) params.gender = query.gender
  if (query.scent?.length) params.scent = query.scent
  if (query.volume?.length) params.volume = query.volume
  if (query.priceMin !== undefined) params.priceMin = query.priceMin
  if (query.priceMax !== undefined) params.priceMax = query.priceMax
  if (query.inStock !== undefined) params.inStock = query.inStock
  if (query.page !== undefined) params.page = query.page
  if (query.size !== undefined) params.size = query.size
  if (query.sort) params.sort = query.sort
  return params
}
