import type { components, operations } from '@/types/api/product-service'

/**
 * Catalogue state and its single source of truth: the URL (requirements §1 — filters,
 * sort and page are shareable and the back button works).
 *
 * Everything here is pure: the URL is parsed into `CatalogueFilters`, written back as
 * search params, and mapped to the exact wire format of `GET /api/products`. No React.
 *
 * Wire names come from the snapshot (`npm run api:op -- "/api/products"`); the query and
 * enum types are derived from the generated DTOs so they cannot drift from the spec.
 */
type ListQueryDto = NonNullable<operations['getProductCatalog']['parameters']['query']>

export type ProductSort = NonNullable<ListQueryDto['sort']>
export type GenderFilter = NonNullable<ListQueryDto['gender']>[number]
export type ScentFilter = NonNullable<ListQueryDto['scent']>[number]
export type CatalogueQueryDto = ListQueryDto

export type CatalogItemDto = components['schemas']['CatalogItemResponse']
export type ProductPageDto = components['schemas']['PageResponseCatalogItemResponse']
export type FacetsDto = components['schemas']['CatalogFacetsResponse']

/** Requirements §1: the catalogue always shows 20 per page. */
export const PAGE_SIZE = 20

/** `NEWEST` is the backend default, so it is not put in the URL or sent over the wire. */
const DEFAULT_SORT: ProductSort = 'NEWEST'
const SORTS: readonly ProductSort[] = ['NEWEST', 'PRICE_ASC', 'PRICE_DESC', 'NAME']

/** `page` is 1-based here (it is what a person reads) and 0-based on the wire. */
export type CatalogueFilters = {
  brand: string[]
  gender: GenderFilter[]
  scent: ScentFilter[]
  volume: number[]
  priceMin?: number
  priceMax?: number
  inStock: boolean
  sort?: ProductSort
  page: number
}

export const defaultFilters: CatalogueFilters = {
  brand: [],
  gender: [],
  scent: [],
  volume: [],
  inStock: false,
  page: 1,
}

export function parseFilters(search: URLSearchParams): CatalogueFilters {
  return {
    brand: uniqueStrings(search.getAll('brand')),
    gender: uniqueStrings(search.getAll('gender')) as GenderFilter[],
    scent: uniqueStrings(search.getAll('scent')) as ScentFilter[],
    volume: uniqueNumbers(search.getAll('volume').map(toPositiveInt)),
    priceMin: toPrice(search.get('priceMin')),
    priceMax: toPrice(search.get('priceMax')),
    inStock: search.get('inStock') === 'true',
    sort: SORTS.includes(search.get('sort') as ProductSort)
      ? (search.get('sort') as ProductSort)
      : undefined,
    page: Math.max(1, toPositiveInt(search.get('page'))),
  }
}

/** Defaults are omitted so a plain `/catalogue` stays clean and shareable. */
export function writeFilters(filters: CatalogueFilters): URLSearchParams {
  const search = new URLSearchParams()

  for (const value of filters.brand) search.append('brand', value)
  for (const value of filters.gender) search.append('gender', value)
  for (const value of filters.scent) search.append('scent', value)
  for (const value of filters.volume) search.append('volume', String(value))

  if (filters.priceMin !== undefined) search.set('priceMin', String(filters.priceMin))
  if (filters.priceMax !== undefined) search.set('priceMax', String(filters.priceMax))
  if (filters.inStock) search.set('inStock', 'true')
  if (filters.sort && filters.sort !== DEFAULT_SORT) search.set('sort', filters.sort)
  if (filters.page > 1) search.set('page', String(filters.page))

  return search
}

/** The request body of both catalogue calls, page converted to the API's 0-based form. */
export function toApiQuery(filters: CatalogueFilters, size = PAGE_SIZE): CatalogueQueryDto {
  return {
    brand: filters.brand.length ? filters.brand : undefined,
    gender: filters.gender.length ? filters.gender : undefined,
    scent: filters.scent.length ? filters.scent : undefined,
    volume: filters.volume.length ? filters.volume : undefined,
    priceMin: filters.priceMin,
    priceMax: filters.priceMax,
    inStock: filters.inStock || undefined,
    page: filters.page - 1,
    size,
    sort: filters.sort && filters.sort !== DEFAULT_SORT ? filters.sort : undefined,
  }
}

/** `sort` is optional on the wire; the UI shows the label of whatever is in effect. */
export function activeSort(filters: CatalogueFilters): ProductSort {
  return filters.sort ?? DEFAULT_SORT
}

/** Keeps the order the backend used; drops blanks and duplicates. */
function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim() !== ''))]
}

/** A volume of 0 is what `toPositiveInt` answers for junk, so it goes away here. */
function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values.filter((value) => value > 0))]
}

function toPositiveInt(value: string | null): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0
}

function toPrice(value: string | null): number | undefined {
  const parsed = Number(value)
  if (value === null || value.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
    return undefined
  }
  return parsed
}
