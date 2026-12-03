import { describe, expect, it } from 'vitest'
import type { CartLine } from '@/features/cart/cart-store'
import type { ProductDetailDto } from '@/features/product-details/api'
import { summarizeCart, toCartLineView, toCartLineViews, type ProductRefreshResult } from '@/features/cart/mappers'

/** Shaped from `ProductResponse` / `VariantResponse` in the product snapshot. */
const product = (overrides: ProductDetailDto = {}): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  variants: [{ sku: 'sku-50', volumeMl: 50, price: 3400, active: true, inStock: true }],
  ...overrides,
})

const line = (overrides: Partial<CartLine> = {}): CartLine => ({
  sku: 'sku-50',
  productId: 'p-1',
  quantity: 2,
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/old.jpg',
  ...overrides,
})

const loaded = (detail: ProductDetailDto | undefined): ProductRefreshResult => ({
  status: 'loaded',
  product: detail,
})

describe('toCartLineView — a confirmed line', () => {
  it('displays and totals the server price, and says the price changed', () => {
    const view = toCartLineView(line(), loaded(product()))

    expect(view).toMatchObject({
      refreshState: 'ok',
      price: 3400, // what the server says now
      storedPrice: 3200, // what the line remembered
      priceChanged: true,
      name: 'Écharde',
      image: 'https://cdn.example/1.jpg', // server image replaces the snapshot
      volumeMl: 50,
      quantity: 2,
    })
  })

  it('stays quiet when the price did not move', () => {
    const view = toCartLineView(line({ price: 3400 }), loaded(product()))
    expect(view.priceChanged).toBe(false)
    expect(view.refreshState).toBe('ok')
  })

  it('keeps the stored price if the server sent none', () => {
    const view = toCartLineView(
      line(),
      loaded(product({ variants: [{ sku: 'sku-50', volumeMl: 50, active: true, inStock: true }] })),
    )
    expect(view).toMatchObject({ refreshState: 'ok', price: 3200, priceChanged: false })
  })

  it('waits instead of guessing: a pending refresh keeps the stored values', () => {
    const view = toCartLineView(line(), { status: 'pending' })
    expect(view).toMatchObject({ refreshState: 'pending', price: 3200, priceChanged: false })
    expect(view.unavailableReason).toBeUndefined()
  })
})

describe('toCartLineView — a line the backend no longer accepts', () => {
  it('marks a 404 product not-found', () => {
    expect(toCartLineView(line(), { status: 'error', notFound: true })).toMatchObject({
      refreshState: 'unavailable',
      unavailableReason: 'not-found',
    })
  })

  it('marks a product that came back without an id', () => {
    expect(toCartLineView(line(), loaded(undefined))).toMatchObject({ unavailableReason: 'not-found' })
  })

  it('marks a SKU the product no longer has', () => {
    const view = toCartLineView(line(), loaded(product({ variants: [{ sku: 'other', active: true, inStock: true }] })))
    expect(view).toMatchObject({ refreshState: 'unavailable', unavailableReason: 'variant-unavailable' })
  })

  // Owner decision (F10b): a product taken off the storefront is not sold, so a line that was
  // in the cart before it was hidden is marked and excluded — even while its variant is active
  // and in stock. The backend stays the one refusing the order; the cart only says so first.
  it('marks a line of a product that was hidden after it was added', () => {
    const view = toCartLineView(line(), loaded(product({ active: false })))

    expect(view).toMatchObject({
      refreshState: 'unavailable',
      unavailableReason: 'product-inactive',
      price: 3200, // like every marked line, it keeps the price it stored; only the total leaves it out
    })
  })

  it('keeps a line when the response simply does not say whether the product is active', () => {
    expect(toCartLineView(line(), loaded(product({ active: undefined }))).refreshState).toBe('ok')
  })

  it('marks an inactive variant unavailable even while it is in stock', () => {
    const view = toCartLineView(
      line(),
      loaded(product({ variants: [{ sku: 'sku-50', volumeMl: 50, price: 3400, active: false, inStock: true }] })),
    )
    expect(view.unavailableReason).toBe('variant-unavailable')
  })

  it('marks an out-of-stock variant, keeping its price visible', () => {
    const view = toCartLineView(
      line(),
      loaded(product({ variants: [{ sku: 'sku-50', volumeMl: 50, price: 3400, active: true, inStock: false }] })),
    )
    expect(view).toMatchObject({ unavailableReason: 'out-of-stock', price: 3200 })
  })

  it('marks a refresh that failed for another reason as unknown, not as gone', () => {
    expect(toCartLineView(line(), { status: 'error', notFound: false })).toMatchObject({
      refreshState: 'unavailable',
      unavailableReason: 'error',
    })
  })
})

describe('summarizeCart', () => {
  const outOfStock = toCartLineView(
    line({ sku: 'sku-gone', quantity: 3, price: 9999 }),
    loaded(product({ variants: [{ sku: 'sku-gone', volumeMl: 50, price: 9999, active: true, inStock: false }] })),
  )
  const ok = toCartLineView(line({ quantity: 2 }), loaded(product()))
  const pending = toCartLineView(line({ sku: 'sku-100', productId: 'p-2', quantity: 1, price: 5400 }), {
    status: 'pending',
  })

  it('excludes unavailable lines from the total and counts them separately', () => {
    const summary = summarizeCart([ok, outOfStock, pending])

    // 3400 × 2 (confirmed) + 5400 × 1 (not confirmed yet); the 9999 line is excluded.
    expect(summary.total).toBe(3400 * 2 + 5400)
    expect(summary).toMatchObject({ availableItems: 3, unavailableLines: 1, pendingLines: 1, priceChangedLines: 1 })
  })

  it('totals to zero when nothing can be ordered', () => {
    expect(summarizeCart([outOfStock]).total).toBe(0)
  })

  it('maps lines to views by product id, one request per product', () => {
    const views = toCartLineViews(
      [line({ sku: 'sku-a', productId: 'p-1' }), line({ sku: 'sku-b', productId: 'p-1' }), line({ sku: 'sku-c', productId: 'p-9' })],
      new Map<string, ProductRefreshResult>([['p-1', loaded(product({ variants: [{ sku: 'sku-a', active: true, inStock: true, price: 10 }] }))]]),
    )

    expect(views.map((view) => view.refreshState)).toEqual(['ok', 'unavailable', 'pending'])
    expect(views[1]?.unavailableReason).toBe('variant-unavailable')
  })
})
