import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/product-service'

/**
 * The public product-read endpoint (AGENTS.md §7: there is no per-SKU endpoint and no
 * cart-service, so a cart line is refreshed through its product too — the cart imports
 * this module rather than declaring the call a second time).
 */
export type ProductDetailDto = components['schemas']['ProductResponse']
export type VariantDto = components['schemas']['VariantResponse']

/** `productId` can come from any URL or a persisted cart line, so it is escaped. */
export function fetchProductDetail(productId: string, signal?: AbortSignal): Promise<ProductDetailDto> {
  return apiRequest<ProductDetailDto>(`/api/products/${encodeURIComponent(productId)}`, { signal })
}
