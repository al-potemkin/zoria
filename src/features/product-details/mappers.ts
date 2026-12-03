import type { NewCartLine } from '@/features/cart/cart-store'
import { strings } from '@/lib/strings'
import type { ProductDetailDto } from '@/features/product-details/api'

/**
 * DTO → view model (AGENTS.md §5: pages never touch the DTO shape). The spec marks every
 * field optional, so this is also where "no id", "no price" and "no images" are decided —
 * the components below can then be declarative.
 */

export type ProductVariantView = {
  sku: string
  volumeMl: number | null
  /** `null` when the server sent none: shown as «не указано», never as a made-up zero. */
  price: number | null
  inStock: boolean
}

export type ProductView = {
  id: string
  name: string
  brand: string
  description: string
  /** Raw enum values; `lib/labels.ts` resolves the Russian text at render time. */
  gender: string
  scents: string[]
  images: string[]
  /** Only variants the shop sells (`active: true`). Out-of-stock ones stay, flagged. */
  variants: ProductVariantView[]
  /**
   * Whether the product is on the storefront. `false` reaches a view only for a
   * PRODUCT_MANAGER (the gateway 404s a hidden product for everyone else), and a hidden
   * product is **not buyable** from the storefront (owner, 2026-12-02).
   */
  active: boolean
}

/** `mainImage` first, then the gallery — each URL once, because the gallery may repeat it. */
export function toImages(product: ProductDetailDto): string[] {
  const seen = new Set<string>()
  const images: string[] = []

  for (const url of [product.mainImage, ...(product.gallery ?? [])]) {
    if (typeof url !== 'string' || url.trim() === '' || seen.has(url)) continue
    seen.add(url)
    images.push(url)
  }

  return images
}

export function toVariants(product: ProductDetailDto): ProductVariantView[] {
  const variants: ProductVariantView[] = []

  for (const variant of product.variants ?? []) {
    // A variant without an SKU has no identity: it cannot be selected, priced or ordered.
    if (typeof variant.sku !== 'string' || variant.sku === '') continue
    if (variant.active !== true) continue

    variants.push({
      sku: variant.sku,
      volumeMl: typeof variant.volumeMl === 'number' ? variant.volumeMl : null,
      price: typeof variant.price === 'number' && Number.isFinite(variant.price) ? variant.price : null,
      inStock: variant.inStock === true,
    })
  }

  return variants
}

/**
 * `null` when the page must show its not-found state: no id to work with, or a product the
 * shop has deactivated. The contract answers `404` for that case (the re-exported
 * `product-service.json` says so in words: “Inactive products are only accessible to
 * PRODUCT_MANAGER; other users receive 404”); if such a body arrives anyway, the user gets
 * the same page state instead of a dead-end.
 *
 * `showInactive: true` is the one case the owner named out of that (2026-12-02, Q25): a
 * PRODUCT_MANAGER who clicked a hidden tile in the catalogue — the gateway sent that tile to
 * them, and `GET /api/products/{id}` sends them the product, so they see the card rather than
 * “товар не найден”. The flag is the caller's reading of the viewer's role; the mapper never
 * looks at a token.
 */
export function toProductView(
  product: ProductDetailDto | undefined,
  { showInactive = false }: { showInactive?: boolean } = {},
): ProductView | null {
  if (!product?.id) return null
  if (product.active === false && !showInactive) return null

  return {
    id: product.id,
    name: product.name ?? '',
    brand: product.brand ?? '',
    description: product.description ?? '',
    gender: product.gender ?? '',
    scents: product.scentFamilies ?? [],
    images: toImages(product),
    variants: toVariants(product),
    // The flag is optional in the contract; only an explicit `false` says "hidden".
    active: product.active !== false,
  }
}

/** A volume in the customer's words: «50 мл», or the honest «не указано». */
export function volumeLabel(volumeMl: number | null): string {
  return volumeMl === null
    ? strings.common.notSpecified
    : `${volumeMl} ${strings.catalogue.ml}`
}

/** Preselect the first available volume; if nothing is in stock, the first listed one. */
export function defaultVariant(variants: ProductVariantView[]): ProductVariantView | null {
  return variants.find((variant) => variant.inStock) ?? variants[0] ?? null
}

/**
 * The variant the page renders, in order of precedence: what the user clicked, then the
 * volume the catalogue link asked for (`?volume=30`), then the preselection. A value that
 * is no longer sold falls through to the next tier instead of dead-ending.
 */
export function resolveVariant(
  variants: ProductVariantView[],
  pickedSku: string | null,
  requestedVolumeMl: number | null = null,
): ProductVariantView | null {
  if (pickedSku !== null) {
    const picked = variants.find((variant) => variant.sku === pickedSku)
    if (picked) return picked
  }

  if (requestedVolumeMl !== null && Number.isFinite(requestedVolumeMl)) {
    const requested = variants.find((variant) => variant.volumeMl === requestedVolumeMl)
    if (requested) return requested
  }

  return defaultVariant(variants)
}

/** A cart line needs a price and stock to make sense; a priceless variant cannot be added. */
export function canAdd(variant: ProductVariantView | null): variant is ProductVariantView {
  return variant !== null && variant.inStock && variant.price !== null
}

/**
 * The snapshot a cart line stores (AGENTS.md §7): display values only, for a variant that
 * can actually be ordered. The product page and the catalogue's quick-add build it here, so
 * the two can never disagree about what a line holds. Nothing priced is sent anywhere — the
 * backend prices the order.
 *
 * A hidden product never becomes a line (owner, 2026-12-02): “unbuyable from the storefront”.
 * Its volumes and prices stay on the page as information; there is simply nothing to add.
 */
export function toCartLine(
  product: ProductView,
  variant: ProductVariantView | null,
): NewCartLine | null {
  if (!product.active) return null
  if (!variant || !variant.inStock || variant.price === null) return null

  return {
    sku: variant.sku,
    productId: product.id,
    name: product.name,
    brand: product.brand,
    volumeMl: variant.volumeMl,
    price: variant.price,
    image: product.images[0] ?? null,
  }
}
