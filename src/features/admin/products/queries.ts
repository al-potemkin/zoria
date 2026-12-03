import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  activateProduct,
  createProduct,
  fetchProductsPage,
  hideProduct,
  type CreateProductDto,
  type ProductDto,
} from '@/features/admin/products/api'
import {
  emptyProductView,
  toProductView,
  toRowDetail,
  type ProductRow,
  type ProductTableView,
  type ProductRowDetail,
} from '@/features/admin/products/mappers'
import type { ProductFilters } from '@/features/admin/products/filters'
import { adminKeys } from '@/features/admin/query-keys'
import { useDelayedReread } from '@/features/admin/useDelayedReread'
import { fetchProductDetail } from '@/features/product-details/api'

/**
 * Server state of the products panel. TanStack Query owns all of it (AGENTS.md §5); the three keys are
 * the whole story:
 *
 * - the **page** being looked at, keyed by its `page`/`size`;
 * - the **one-product read** every row needs for its variant count and its `updatedAt` — under
 *   `adminKeys.product(id)`, the same key the warehouse panel uses for the product's *name*, so the two
 *   panels never read the same perfume twice;
 * - `adminKeys.all`, what the delayed re-read walks after a write: the catalogue is a Kafka producer
 *   (`inStock` of a new variant, the stock row of that variant), so the table is re-read once after an
 *   action and never polled.
 */
export const productKeys = {
  all: [...adminKeys.all, 'products'] as const,
  list: (filters: ProductFilters) => [...productKeys.all, 'list', filters] as const,
}

export function productsListOptions(filters: ProductFilters) {
  return queryOptions({
    queryKey: productKeys.list(filters),
    queryFn: async ({ signal }): Promise<ProductTableView> =>
      toProductView(await fetchProductsPage(filters, signal)),
    // Paging must not blank the table (as in the other two panels).
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export function useProductsTable(filters: ProductFilters) {
  const query = useQuery(productsListOptions(filters))
  const scheduleReread = useDelayedReread(productKeys.all)

  return {
    ...query,
    // `view` is never `undefined`: the page reads rows, an empty state and a pager out of it, and the
    // same question asked four times with `?.` is four chances to answer it differently.
    view: query.data ?? emptyProductView,
    scheduleReread,
  }
}

/**
 * The part of a row that the list response does not carry: `updatedAt` and the variant flags.
 *
 * It is a second request per row, and that is the honest cost of a column the list endpoint does not
 * answer — the same trade the warehouse panel made for product names, against the same reason: the
 * document asks for the column, `GET /api/products` has no such field, and inventing one is not an
 * option. `GET /api/products/{id}` is the only endpoint that has it, and the re-exported spec says the
 * `PRODUCT_MANAGER` reading this screen may ask for it (an inactive product answers `404` to everyone
 * else). Cached, never retried, **no spinner and no error of its own**: a cell that twitches and then
 * prints «—» anyway says nothing a manager can act on, and the list row above it is already complete.
 *
 * Recorded as a question for the owner: if `CatalogItemResponse` grew `updatedAt` and the variant
 * flags, this fan-out would go away.
 */
export function productDetailOptions(productId: string) {
  return queryOptions({
    queryKey: adminKeys.product(productId),
    queryFn: ({ signal }) => fetchProductDetail(productId, signal),
    staleTime: 60_000,
    retry: false,
  })
}

/** The two numbers and the date of one row, or `null` while they are unknown. */
export function useProductRowDetail(productId: string): ProductRowDetail | null {
  const query = useQuery({
    ...productDetailOptions(productId),
    enabled: productId !== '',
    select: (dto) => toRowDetail(dto),
  })

  return query.data ?? null
}

/** A `201` is a fact about the catalogue the table has not seen yet, so it is handed to the caller. */
export function useProductCreate() {
  const client = useQueryClient()
  const scheduleReread = useDelayedReread(productKeys.all)

  return useMutation<ProductDto, Error, CreateProductDto>({
    mutationFn: (body) => createProduct(body),
    onSuccess: (product) => {
      // The new perfume goes to the end of the list (hidden products are last, and a new one is
      // hidden), so the page being looked at may well not contain it: the list is asked again rather
      // than patched. Its own read is already known, so it is put in the cache the row would use.
      if (product.id) client.setQueryData(adminKeys.product(product.id), product)
      void client.invalidateQueries({ queryKey: productKeys.all })
      scheduleReread()
    },
  })
}

/** The two writes that change a row the manager is looking at, and therefore patch it. */
function patchRow(
  client: ReturnType<typeof useQueryClient>,
  filters: ProductFilters,
  id: string,
  patch: Partial<ProductRow>,
) {
  client.setQueryData<ProductTableView>(productKeys.list(filters), (cached) =>
    cached
      ? { ...cached, rows: cached.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)) }
      : cached,
  )
}

/**
 * `POST …/activate` → `200` + the product. The row is replaced from the response when the response
 * carries the flag — the requirement is "the row is updated from the backend response", not "the row is
 * marked active because the request succeeded". The `409` («no active variants») is the case where
 * nothing changes, and the invalidation below is what makes the table show the truth either way.
 */
export function useProductActivate(filters: ProductFilters) {
  const client = useQueryClient()
  const scheduleReread = useDelayedReread(productKeys.all)

  return useMutation<ProductDto, Error, string>({
    mutationFn: (id) => activateProduct(id),
    onSuccess: (product, id) => {
      if (typeof product.active === 'boolean') patchRow(client, filters, id, { active: product.active })
      if (product.id) client.setQueryData(adminKeys.product(product.id), product)
      void client.invalidateQueries({ queryKey: productKeys.all })
      scheduleReread()
    },
  })
}

/**
 * Hide — `DELETE` answers `204` with nothing, so there is **no response to patch the row from**: the
 * requirement says the product is re-fetched, and that is exactly what happens here (list + this
 * product's own read), with the delayed re-read on top for the storefront-side effects.
 */
export function useProductHide() {
  const client = useQueryClient()
  const scheduleReread = useDelayedReread(productKeys.all)

  return useMutation<undefined, Error, string>({
    mutationFn: (id) => hideProduct(id),
    onSuccess: (_nothing, id) => {
      client.removeQueries({ queryKey: adminKeys.product(id) })
      void client.invalidateQueries({ queryKey: productKeys.all })
      scheduleReread()
    },
  })
}
