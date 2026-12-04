import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/product-service'
import { toWireQuery, type ProductFilters } from '@/features/admin/products/filters'

/**
 * The product writes of the management panel (F10a): create, edit, activate, hide, and the two operations
 * of one variant — its price and its flag, and a new volume for a perfume that already exists. Hiding is
 * the panel's "delete" and the contract spells it `DELETE` → `204`, which is why there is no
 * "deactivate" call here.
 *
 * Every function below is called by this panel and by nothing else (AGENTS.md §3).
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
/** One new volume for a product that exists: `sku`, `volumeMl`, `price`, `active`. */
export type VariantRequestDto = components['schemas']['VariantRequest']
/** What a variant answers to: `price` and `active`, both optional on the wire. */
export type UpdateVariantDto = components['schemas']['UpdateVariantRequest']
/** One volume of a perfume, as `ProductResponse.variants` carries it. Every field is optional. */
export type VariantDto = components['schemas']['VariantResponse']

/**
 * The body of `PUT /api/products/{id}`: the product's own fields, and nothing else. The snapshot gives
 * it no `variants` (a volume is created and changed through the two variant endpoints) and no `active`
 * (that is «Скрыть» / «Активировать», which can answer `409`).
 */
export type UpdateProductDto = components['schemas']['UpdateProductRequest']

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
 * `PUT /api/products/{id}` → `200` + the whole product (owner request, 2026-12-04: «Добавь функционал
 * редактирования товара»). The snapshot lists `400`, `401`, `403`, `404`, `500` and **no `409`**: an
 * edit cannot collide with anything, because the article of a variant is not part of this request. A
 * `400` with `errors[]` lands on the fields like it does on create.
 */
export function updateProduct(productId: string, body: UpdateProductDto): Promise<ProductDto> {
  return apiRequest<ProductDto>(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    body,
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

/**
 * `POST /api/products/{id}/variants` → `201` + the whole product (the snapshot answers a variant write
 * with the product, not with the variant, so the card and the row both refresh from one response).
 * `conflict: 'productCreate'` is the `409` this operation has — the same collision the create form can
 * meet: an SKU or a volume already used. There is no `409` for the PATCH below, so none is named here.
 */
export function addProductVariant(productId: string, body: VariantRequestDto): Promise<ProductDto> {
  return apiRequest<ProductDto>(`/api/products/${encodeURIComponent(productId)}/variants`, {
    method: 'POST',
    body,
    conflict: 'productCreate',
  })
}

/**
 * `PATCH /api/products/{id}/variants/{sku}` → `200` + the whole product. The article is in the path and
 * never in the body: the snapshot states that the SKU cannot be changed after creation, and `price` and
 * `active` are the only two fields `UpdateVariantRequest` has.
 */
export function updateProductVariant(
  productId: string,
  sku: string,
  body: UpdateVariantDto,
): Promise<ProductDto> {
  return apiRequest<ProductDto>(
    `/api/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(sku)}`,
    { method: 'PATCH', body },
  )
}
