import type { CartLine } from '@/features/cart/cart-store'
import type { ProductDetailDto } from '@/features/product-details/api'

/**
 * DTO + stored line → the cart view model. Pure (no React, no store) so the three
 * outcomes the contract allows are testable on their own.
 *
 * The backend is authoritative for price and availability, therefore:
 * - a refreshed line displays and totals the **server** price, and says so when it moved;
 * - a product that disappeared (`404`), a product taken off the storefront, a variant that is
 *   missing or inactive, and `inStock=false` all mark the line **unavailable** — it stays in the
 *   cart, is excluded from the total and can only be removed by the user (never silently dropped);
 * - a line whose refresh has not come back yet keeps its stored values and is counted as
 *   "not confirmed" so the total can be labelled an estimate.
 */

export type RefreshState = 'pending' | 'ok' | 'unavailable'

export type UnavailableReason =
  | 'not-found'
  | 'product-inactive'
  | 'variant-unavailable'
  | 'out-of-stock'
  | 'error'

/** What the refresh call produced for one product. */
export type ProductRefreshResult =
  | { status: 'pending' }
  | { status: 'loaded'; product: ProductDetailDto | undefined }
  | { status: 'error'; notFound: boolean }

export type CartLineView = {
  sku: string
  productId: string
  quantity: number
  name: string
  brand: string
  volumeMl: number | null
  image: string | null
  /** The price to display and to total: the server value once refreshed. */
  price: number
  /** What the line stored when it was added — shown as the previous price. */
  storedPrice: number
  refreshState: RefreshState
  unavailableReason?: UnavailableReason
  /** `true` only when the server answered with a price different from the stored one. */
  priceChanged: boolean
}

export type CartSummary = {
  /** Sum of `price × quantity` over the lines that are not unavailable. */
  total: number
  /** Items in lines that can still be ordered. */
  availableItems: number
  unavailableLines: number
  pendingLines: number
  priceChangedLines: number
}

/** Only an explicit `active: true` variant may be ordered (AGENTS.md §7). */
function findVariant(product: ProductDetailDto, sku: string) {
  return (product.variants ?? []).find((variant) => variant.sku === sku && variant.active === true)
}

export function toCartLineView(line: CartLine, result: ProductRefreshResult): CartLineView {
  const base: CartLineView = {
    sku: line.sku,
    productId: line.productId,
    quantity: line.quantity,
    name: line.name,
    brand: line.brand,
    volumeMl: line.volumeMl,
    image: line.image,
    price: line.price,
    storedPrice: line.price,
    refreshState: 'pending',
    priceChanged: false,
  }

  if (result.status === 'pending') return base

  if (result.status === 'error') {
    return {
      ...base,
      refreshState: 'unavailable',
      unavailableReason: result.notFound ? 'not-found' : 'error',
    }
  }

  const product = result.product
  if (!product) return { ...base, refreshState: 'unavailable', unavailableReason: 'not-found' }

  // A product taken off the storefront is not sold, whatever its variant says (owner decision,
  // F10b). A line that was sitting in the cart when the perfume was hidden is marked and left
  // for the user to remove — never dropped, never quietly ordered.
  if (product.active === false) {
    return { ...base, refreshState: 'unavailable', unavailableReason: 'product-inactive' }
  }

  const variant = findVariant(product, line.sku)
  if (!variant) return { ...base, refreshState: 'unavailable', unavailableReason: 'variant-unavailable' }
  if (variant.inStock !== true) {
    return { ...base, refreshState: 'unavailable', unavailableReason: 'out-of-stock' }
  }

  // Server display values win over the snapshot stored with the line.
  const price = typeof variant.price === 'number' && Number.isFinite(variant.price) ? variant.price : line.price

  return {
    ...base,
    name: typeof product.name === 'string' && product.name !== '' ? product.name : line.name,
    brand: typeof product.brand === 'string' && product.brand !== '' ? product.brand : line.brand,
    image: typeof product.mainImage === 'string' ? product.mainImage : line.image,
    volumeMl: typeof variant.volumeMl === 'number' ? variant.volumeMl : line.volumeMl,
    price,
    refreshState: 'ok',
    priceChanged: price !== line.price,
  }
}

export function toCartLineViews(lines: CartLine[], results: Map<string, ProductRefreshResult>): CartLineView[] {
  return lines.map((line) => toCartLineView(line, results.get(line.productId) ?? { status: 'pending' }))
}

export function summarizeCart(views: CartLineView[]): CartSummary {
  const summary: CartSummary = {
    total: 0,
    availableItems: 0,
    unavailableLines: 0,
    pendingLines: 0,
    priceChangedLines: 0,
  }

  for (const view of views) {
    if (view.refreshState === 'unavailable') {
      summary.unavailableLines += 1
      continue
    }
    if (view.refreshState === 'pending') summary.pendingLines += 1
    if (view.priceChanged) summary.priceChangedLines += 1

    summary.total += view.price * view.quantity
    summary.availableItems += view.quantity
  }

  return summary
}
