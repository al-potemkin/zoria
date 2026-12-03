import { describe, expect, it } from 'vitest'
import {
  canAdd,
  defaultVariant,
  resolveVariant,
  toImages,
  toProductView,
  toVariants,
} from '@/features/product-details/mappers'
import type { ProductDetailDto } from '@/features/product-details/api'

/** Every field is optional in the contract, so fixtures stay short by overriding what matters. */
const product = (overrides: ProductDetailDto = {}): ProductDetailDto => ({
  id: 'p-1',
  name: 'Ночной ирис',
  brand: 'Maison Zoria',
  description: 'Ирис, фиалка, немного ветивера.',
  gender: 'UNISEX',
  scentFamilies: ['FLORAL', 'WOODY'],
  mainImage: 'https://cdn.example/main.jpg',
  gallery: ['https://cdn.example/box.jpg', 'https://cdn.example/flat.jpg'],
  active: true,
  variants: [
    { sku: 'iris-30', volumeMl: 30, price: 2100, active: true, inStock: false },
    { sku: 'iris-50', volumeMl: 50, price: 3400, active: true, inStock: true },
    { sku: 'iris-100', volumeMl: 100, price: 5400, active: true, inStock: true },
  ],
  ...overrides,
})

describe('toImages', () => {
  it('puts the main image first and keeps the gallery order', () => {
    expect(toImages(product()).map((url) => url.split('/').pop())).toEqual([
      'main.jpg',
      'box.jpg',
      'flat.jpg',
    ])
  })

  it('drops duplicates and blank values, because the gallery may repeat the main photo', () => {
    const images = toImages(
      product({
        mainImage: 'https://cdn.example/main.jpg',
        gallery: ['https://cdn.example/main.jpg', '', 'https://cdn.example/box.jpg'],
      }),
    )

    expect(images).toEqual(['https://cdn.example/main.jpg', 'https://cdn.example/box.jpg'])
  })

  it('returns nothing when the product has no images at all', () => {
    expect(toImages(product({ mainImage: undefined, gallery: undefined }))).toEqual([])
  })
})

describe('toVariants', () => {
  it('keeps only variants the shop sells', () => {
    const variants = toVariants(
      product({
        variants: [
          { sku: 'on', active: true, inStock: true },
          { sku: 'off', active: false, inStock: true },
        ],
      }),
    )

    expect(variants.map((variant) => variant.sku)).toEqual(['on'])
  })

  it('keeps an out-of-stock variant, flagged, so the page can still show it', () => {
    expect(toVariants(product())[0]).toMatchObject({ sku: 'iris-30', inStock: false })
  })

  it('skips a variant without an SKU and reads a missing price as none', () => {
    const variants = toVariants(
      product({
        variants: [
          { sku: '', active: true, inStock: true },
          { active: true, inStock: true },
          { sku: 'no-price', volumeMl: 50, active: true, inStock: true },
        ],
      }),
    )

    expect(variants).toEqual([{ sku: 'no-price', volumeMl: 50, price: null, inStock: true }])
  })
})

describe('toProductView', () => {
  it('maps the fields the page renders', () => {
    const view = toProductView(product())

    expect(view).toMatchObject({
      id: 'p-1',
      name: 'Ночной ирис',
      brand: 'Maison Zoria',
      gender: 'UNISEX',
      scents: ['FLORAL', 'WOODY'],
    })
    expect(view?.variants).toHaveLength(3)
  })

  it('has no view for a product without an id', () => {
    expect(toProductView(product({ id: undefined }))).toBeNull()
    expect(toProductView(undefined)).toBeNull()
  })

  it('has no view for a deactivated product: the same page state as a 404', () => {
    expect(toProductView(product({ active: false }))).toBeNull()
  })

  it('has a view for a deactivated product when the caller says the viewer may see it', () => {
    // Q25: the page passes this flag for a PRODUCT_MANAGER, the only viewer the gateway
    // answers with a hidden product at all.
    expect(toProductView(product({ active: false }), { showInactive: true })).toMatchObject({
      id: 'p-1',
      name: 'Ночной ирис',
      active: false,
    })
  })
})

describe('variant resolution', () => {
  const variants = toVariants(product())

  it('preselects the first variant in stock, not the first listed', () => {
    expect(defaultVariant(variants)?.sku).toBe('iris-50')
  })

  it('falls back to the first variant when nothing is in stock', () => {
    const soldOut = variants.map((variant) => ({ ...variant, inStock: false }))
    expect(defaultVariant(soldOut)?.sku).toBe('iris-30')
  })

  it('follows what the user clicked', () => {
    expect(resolveVariant(variants, 'iris-100')?.sku).toBe('iris-100')
  })

  it('honours the volume the catalogue link asked for, until the user clicks', () => {
    expect(resolveVariant(variants, null, 30)?.sku).toBe('iris-30')
  })

  it('ignores a volume that is no longer sold', () => {
    expect(resolveVariant(variants, null, 90)?.sku).toBe('iris-50')
    expect(resolveVariant(variants, null, Number.NaN)?.sku).toBe('iris-50')
  })

  it('ignores a stale SKU left by a refetch and falls back to the volume', () => {
    expect(resolveVariant(variants, 'gone', 100)?.sku).toBe('iris-100')
  })

  it('has no variant to show when the product has none', () => {
    expect(resolveVariant([], null, 50)).toBeNull()
  })
})

describe('canAdd', () => {
  const inStock = { sku: 'a', volumeMl: 50, price: 100, inStock: true }

  it('allows only an available variant with a price', () => {
    expect(canAdd(inStock)).toBe(true)
    expect(canAdd({ ...inStock, inStock: false })).toBe(false)
    expect(canAdd({ ...inStock, price: null })).toBe(false)
    expect(canAdd(null)).toBe(false)
  })
})
