import type { CatalogItemDto, ProductDto, ProductPageDto } from '@/features/admin/products/api'

/**
 * The DTOs of the catalogue stop here (AGENTS.md §5). Two view models, because this panel reads the
 * same product from two endpoints that do **not** carry the same things:
 *
 * - `CatalogItemResponse` (the list) — `id, name, brand, gender, mainImage, minPrice, volumes[],
 *   inStock, active`. No `updatedAt`, no per-variant flags, no description, no gallery.
 * - `ProductResponse` (one product) — all of it, `variants[]` with `active` included.
 *
 * So the columns the requirements' table asks for («variants — active out of total», «updated») are
 * not in the list response, and `toRowDetail` is what the second read of each row contributes.
 * Nothing is computed that the backend did not send: `volumes.length` is printed as a count, never
 * as a claim about how many variants are active.
 */

/** One row, straight from the list response. */
export type ProductRow = {
  id: string
  name: string | null
  brand: string | null
  /** The raw enum value; `genderLabel()` prints it, so an unexpected value is still visible. */
  gender: string | null
  mainImage: string | null
  /**
   * `null` when the row did not carry the flag at all. The re-exported spec makes `active` optional
   * and says a customer's row does not have it — a manager's does. «Скрыт» and «—» are different
   * statements and the panel must be able to tell them apart.
   */
  active: boolean | null
  /** Volumes in ml, as the list sent them, in the order it sent them. */
  volumes: number[]
}

export type ProductTableView = {
  rows: ProductRow[]
  page: number | null
  size: number | null
  totalElements: number | null
  totalPages: number | null
}

/** What the table shows before the first answer: no rows, and no page to print. */
export const emptyProductView: ProductTableView = {
  rows: [],
  page: null,
  size: null,
  totalElements: null,
  totalPages: null,
}

/** What only the one-product read can say about a row. `null` = the read has not answered. */
export type ProductRowDetail = {
  activeVariants: number | null
  totalVariants: number | null
  updatedAt: string | null
}

function text(value: string | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function count(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function flag(value: boolean | undefined): boolean | null {
  return typeof value === 'boolean' ? value : null
}

export function toProductRow(dto: CatalogItemDto): ProductRow {
  return {
    id: dto.id ?? '',
    name: text(dto.name),
    brand: text(dto.brand),
    gender: text(dto.gender),
    mainImage: text(dto.mainImage),
    active: flag(dto.active),
    volumes: Array.isArray(dto.volumes)
      ? dto.volumes.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      : [],
  }
}

/** A `content` the gateway did not send is an empty list, not a crash — as in the other two panels. */
export function toProductView(page: ProductPageDto | undefined): ProductTableView {
  const content = Array.isArray(page?.content) ? page.content : []

  return {
    rows: content.map(toProductRow),
    page: count(page?.page),
    size: count(page?.size),
    totalElements: count(page?.totalElements),
    totalPages: count(page?.totalPages),
  }
}

/**
 * The variant column from a full product. Counts are counted **from what arrived**, so a response that
 * omitted `variants` gives `null` (printed «—») rather than `0 из 0`, which would be a number this app
 * invented.
 *
 * The same rule decides `activeVariants`: it is `null` unless **every** variant said whether it is
 * active. `undefined` is not `false` — counting an absent flag as "not active" would tell a manager a
 * perfume has no live volumes when the truth is that the answer never came.
 */
export function toRowDetail(dto: ProductDto | undefined): ProductRowDetail | null {
  if (!dto) return null
  const variants = Array.isArray(dto.variants) ? dto.variants : null
  if (variants === null) return { activeVariants: null, totalVariants: null, updatedAt: null }

  const everyVariantSpeaks = variants.every((variant) => typeof variant.active === 'boolean')

  return {
    activeVariants: everyVariantSpeaks
      ? variants.filter((variant) => variant.active === true).length
      : null,
    totalVariants: variants.length,
    updatedAt: text(dto.updatedAt),
  }
}
