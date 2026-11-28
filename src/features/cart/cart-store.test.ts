import { beforeEach, describe, expect, it } from 'vitest'
import {
  CART_STORAGE_KEY,
  MAX_LINES,
  MAX_QUANTITY,
  clampQuantity,
  sanitizeLines,
  selectCartCount,
  useCartStore,
  type NewCartLine,
} from '@/features/cart/cart-store'

const line = (sku: string, overrides: Partial<NewCartLine> = {}): NewCartLine => ({
  sku,
  productId: `p-${sku}`,
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/1.jpg',
  ...overrides,
})

const cart = () => useCartStore.getState()

function reset(): void {
  localStorage.clear()
  useCartStore.setState({ lines: [] })
}

beforeEach(reset)

describe('cart store — lines', () => {
  it('merges the same SKU into one line', () => {
    expect(cart().add(line('sku-50'))).toBe('added')
    expect(cart().add(line('sku-50'))).toBe('merged')

    expect(cart().lines).toHaveLength(1)
    expect(cart().lines[0]).toMatchObject({ sku: 'sku-50', quantity: 2 })
  })

  it('keeps two volumes of one perfume as two lines', () => {
    cart().add(line('sku-50', { volumeMl: 50 }))
    cart().add(line('sku-100', { productId: 'p-100', volumeMl: 100, price: 5400 }))

    expect(cart().lines.map((entry) => entry.sku)).toEqual(['sku-50', 'sku-100'])
    expect(cart().lines.map((entry) => entry.price)).toEqual([3200, 5400])
  })

  it('adds a quantity greater than one in a single call', () => {
    cart().add(line('sku-50', { quantity: 3 }))
    expect(cart().lines[0]?.quantity).toBe(3)
  })

  it('removes one line, keeps the rest, and clears everything', () => {
    cart().add(line('sku-50'))
    cart().add(line('sku-100', { productId: 'p-100' }))

    cart().remove('sku-50')
    expect(cart().lines.map((entry) => entry.sku)).toEqual(['sku-100'])

    cart().clear()
    expect(cart().lines).toEqual([])
  })

  it('counts items for the header badge', () => {
    cart().add(line('sku-50', { quantity: 2 }))
    cart().add(line('sku-100', { productId: 'p-100' }))

    expect(selectCartCount(cart())).toBe(3)
  })
})

describe('cart store — quantity rules (integer, 1…1000)', () => {
  it.each([
    [undefined, 1],
    [0, 1],
    [-5, 1],
    [1.9, 1],
    [7.7, 7],
    [MAX_QUANTITY + 1, MAX_QUANTITY],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
  ])('clamps %p to %p', (input, expected) => {
    expect(clampQuantity(input)).toBe(expected)
  })

  it('never lets a merge pass the maximum', () => {
    cart().add(line('sku-50', { quantity: MAX_QUANTITY - 1 }))
    cart().add(line('sku-50', { quantity: 50 }))

    expect(cart().lines[0]?.quantity).toBe(MAX_QUANTITY)
  })

  it('clamps setQuantity and ignores an unknown SKU', () => {
    cart().add(line('sku-50'))

    cart().setQuantity('sku-50', 0)
    expect(cart().lines[0]?.quantity).toBe(1)

    cart().setQuantity('sku-50', 4)
    expect(cart().lines[0]?.quantity).toBe(4)

    cart().setQuantity('sku-50', Number.NaN)
    expect(cart().lines[0]?.quantity).toBe(1)

    cart().setQuantity('sku-missing', 9)
    expect(cart().lines[0]?.quantity).toBe(1)
  })

  it('refuses the 51st line and still merges a known SKU', () => {
    for (let index = 0; index < MAX_LINES; index += 1) cart().add(line(`sku-${index}`))
    expect(cart().lines).toHaveLength(MAX_LINES)

    expect(cart().add(line('sku-over-limit'))).toBe('line-limit-reached')
    expect(cart().lines).toHaveLength(MAX_LINES)

    expect(cart().add(line('sku-0'))).toBe('merged')
    expect(cart().lines[0]?.quantity).toBe(2)
  })
})

/** The persisted shape zustand `persist` writes for a `createJSONStorage(() => localStorage)`. */
function readPersisted(): { version?: number; state?: Record<string, unknown> } {
  const raw = localStorage.getItem(CART_STORAGE_KEY)
  return raw ? (JSON.parse(raw) as { version?: number; state?: Record<string, unknown> }) : {}
}

describe('cart store — persistence', () => {
  it('writes only the lines under the cart key', () => {
    cart().add(line('sku-50', { quantity: 2 }))

    const persisted = readPersisted()
    expect(persisted.version).toBe(1)
    expect(Object.keys(persisted.state ?? {})).toEqual(['lines'])
    expect(persisted.state?.lines).toEqual([
      expect.objectContaining({ sku: 'sku-50', productId: 'p-sku-50', quantity: 2, price: 3200 }),
    ])
  })

  it('rehydrates a cart written by an earlier visit', async () => {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({ state: { lines: [line('sku-100', { quantity: 2, productId: 'p-100' })] }, version: 1 }),
    )

    await useCartStore.persist.rehydrate()

    expect(cart().lines).toHaveLength(1)
    expect(cart().lines[0]).toMatchObject({ sku: 'sku-100', quantity: 2 })
    // The actions come from the store, not from storage.
    expect(typeof cart().add).toBe('function')
  })

  it('repairs a hand-edited blob instead of trusting it', async () => {
    const junk = [
      { sku: 'good', productId: 'p-good', quantity: 3 },
      { productId: 'p-no-sku', quantity: 2 }, // no identity → dropped
      { sku: 'good', productId: 'p-good', quantity: 9 }, // duplicate SKU → dropped
      { sku: 'no-product', quantity: 2 }, // cannot be refreshed → dropped
      { sku: 'string-qty', productId: 'p-str', quantity: '12' }, // numeric string → 12
      { sku: 'bad-qty', productId: 'p-bad', quantity: 'many' }, // unusable → 1
      { sku: 'negative-price', productId: 'p-neg', price: -40 }, // → 0
      { sku: 'no-image', productId: 'p-img', image: undefined }, // → null
      'not an object',
    ]

    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ state: { lines: junk }, version: 1 }))
    await useCartStore.persist.rehydrate()

    expect(cart().lines.map((entry) => entry.sku)).toEqual(['good', 'string-qty', 'bad-qty', 'negative-price', 'no-image'])
    expect(cart().lines.map((entry) => entry.quantity)).toEqual([3, 12, 1, 1, 1])
    expect(cart().lines[3]?.price).toBe(0)
    expect(cart().lines[4]?.image).toBeNull()
  })

  it('drops an oversized cart down to the line limit', async () => {
    const many = Array.from({ length: MAX_LINES + 20 }, (_, index) => ({
      sku: `sku-${index}`,
      productId: `p-${index}`,
      quantity: 1,
    }))
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ state: { lines: many }, version: 1 }))

    await useCartStore.persist.rehydrate()
    expect(cart().lines).toHaveLength(MAX_LINES)
  })

  it('starts empty when storage holds something that is not a cart', async () => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ state: { lines: 'oops' }, version: 1 }))
    await useCartStore.persist.rehydrate()

    expect(cart().lines).toEqual([])
    expect(sanitizeLines(null)).toEqual([])
  })
})
