import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/product-service'
import { toWireQuery, type ProductFilters } from '@/features/admin/products/filters'

/**
 * The product writes of the management panel (F10a): create, activate, hide — plus the list they all
 * show the result of. Everything else the panel's document names (`PUT /api/products/{id}`,
 * `POST …/variants`, `PATCH …/variants/{sku}`) is the **other** half of F10a and is deliberately not
 * here: an api function nobody calls is a permission nobody asked for (AGENTS.md §3).
 *
 * Reading a single product is not duplicated in this module either — `fetchProductDetail` from
 * `@/features/product-details/api` is the one call for `GET /api/products/{productId}` (the cart, the
 * product page and the warehouse panel already share it), and `queries.ts` uses it.
 *
 * `PRODUCT_MANAGER` is what the gateway checks on each write; the read of the same list stays public,
 * and the re-exported spec says in words that an inactive product is readable by that role alone and
 * answers `404` to everyone else. The types are the generated ones — the spec marks every field
 * optional, so nothing below assumes a field arrived.
 */
export type CatalogItemDto = components['schemas']['CatalogItemResponse']
export type ProductPageDto = components['schemas']['PageResponseCatalogItemResponse']
export type ProductDto = components['schemas']['ProductResponse']
/** The body of `POST /api/products`, in the shape the snapshot declares. */
export type CreateProductDto = components['schemas']['CreateProductRequest']

/** One page of the panel's list. No catalogue filter is ever sent — see `filters.ts`. */
export function fetchProductsPage(
  filters: ProductFilters,
  signal?: AbortSignal,
): Promise<ProductPageDto> {
  return apiRequest<ProductPageDto>('/api/products', { query: toWireQuery(filters), signal })
}

/**
 * `POST /api/products` → `201` + the whole product. `conflict: 'productCreate'` is the `409` the
 * snapshot describes as "duplicate or already used SKU and volume values"; its Russian sentence is
 * chosen in `lib/errors.ts` and the form keeps its values, because a collision is a fact about the
 * catalogue the manager has to fix, not a reason to retype a perfume.
 */
export function createProduct(body: CreateProductDto): Promise<ProductDto> {
  return apiRequest<ProductDto>('/api/products', { method: 'POST', body, conflict: 'productCreate' })
}

/**
 * `POST /api/products/{id}/activate` → `200` + the product. No dialog in the UI (the requirements say
 * activation needs none), and `conflict: 'productActivate'` is the documented `409` "Product has no
 * active variants and cannot be activated".
 */
export function activateProduct(productId: string): Promise<ProductDto> {
  return apiRequest<ProductDto>(`/api/products/${encodeURIComponent(productId)}/activate`, {
    method: 'POST',
    conflict: 'productActivate',
  })
}

/**
 * Hide — the document calls it the panel's "delete", and it is a soft one: `DELETE` answers `204` with
 * no body (`lib/api.ts` turns an empty body into `undefined`), so the caller re-reads. There is no
 * hard delete anywhere in this contract, which is why the dialog promises «Вернуть можно активацией».
 */
export function hideProduct(productId: string): Promise<undefined> {
  return apiRequest<undefined>(`/api/products/${encodeURIComponent(productId)}`, { method: 'DELETE' })
}
