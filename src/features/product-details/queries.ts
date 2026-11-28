import { queryOptions, useQuery } from '@tanstack/react-query'
import { fetchProductDetail } from '@/features/product-details/api'
import { productKeys } from '@/features/catalogue/queries'

/**
 * One entry point for product details, shared by the product page and the cart refresh.
 * The key lives in the catalogue's `productKeys` factory, so invalidating `productKeys.all`
 * clears lists, facets and details together.
 */
export function productDetailOptions(productId: string) {
  return queryOptions({
    queryKey: [...productKeys.detail(), productId] as const,
    queryFn: ({ signal }) => fetchProductDetail(productId, signal),
    // The global 30 s staleTime is deliberate for browsing, wrong for money: a price or a
    // stock change must be visible as soon as the page or the cart opens.
    staleTime: 0,
  })
}

export function useProductDetail(productId: string | undefined) {
  return useQuery({ ...productDetailOptions(productId ?? ''), enabled: Boolean(productId) })
}
