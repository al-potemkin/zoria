import { describe, expect, it } from 'vitest'
import { emptyProductForm, productFormSchema, productLimits, toCreateRequest } from './schema'
import type { ProductForm } from './schema'
import { strings } from '@/lib/strings'

const copy = strings.admin.products.form

/** A form a manager could actually send, in the strings the form holds. */
const valid = (): ProductForm => ({
  ...emptyProductForm(),
  name: 'Ночной ирис',
  brand: 'Zoria',
  scents: ['FLORAL'],
  mainImage: 'https://cdn.example/iris.jpg',
  variants: [{ sku: 'IRIS-30', volumeMl: '30', price: '1800', active: true }],
})

/** The message the schema attached to one field once that field is broken, or `undefined` if it passed. */
function messageOf(field: string, value: unknown): string | undefined {
  const result = productFormSchema.safeParse({ ...valid(), [field]: value })
  if (result.success) return undefined
  return result.error.issues.find((issue) => issue.path.join('.') === field)?.message
}

/**
 * The rules of the create form (requirements, "Product form" → "Validation"). The gateway checks all
 * of them again; what this screen owes a manager is not finding out about a mistake only after
 * pressing «Сохранить товар».
 *
 * The limits themselves are copied from `docs/backend/openapi/product-service.json`
 * (`CreateProductRequest`, `VariantRequest`) and written here as numbers, in the manner of
 * `stock/validators.test.ts`. Two of them are **stricter than the snapshot** on the owner's answer to
 * Q24: at least one variant, and a volume on every variant.
 */
describe('product form — the required things', () => {
  it.each(['name', 'brand', 'mainImage'] as const)('refuses an empty %s', (field) => {
    expect(messageOf(field, '')).toBe(copy.errors.required)
  })

  /** A field of spaces is what a manager who typed nothing and moved on leaves behind. */
  it.each(['name', 'brand', 'mainImage'] as const)('refuses a %s of spaces', (field) => {
    expect(messageOf(field, '   ')).toBe(copy.errors.required)
  })

  it('refuses a form with no scent family', () => {
    expect(messageOf('scents', [])).toBe(copy.errors.scentsMin)
  })

  it('refuses a product with no variant at all', () => {
    // The snapshot allows `minItems: 0`. The owner's answer to Q24 does not: a perfume with no volume
    // cannot be ordered, so the form asks for one.
    const result = productFormSchema.safeParse({ ...valid(), variants: [] })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message === copy.errors.variantsMin)).toBe(true)
    }
  })
})

describe('product form — the contract’s limits', () => {
  it.each([
    ['name', productLimits.name],
    ['brand', productLimits.brand],
    ['description', productLimits.description],
  ] as const)('accepts %s at its ceiling of %i and refuses one more', (field, max) => {
    expect(productFormSchema.safeParse({ ...valid(), [field]: 'a'.repeat(max) }).success).toBe(true)
    expect(productFormSchema.safeParse({ ...valid(), [field]: 'a'.repeat(max + 1) }).success).toBe(false)
  })

  /**
   * Not the rule of the three fields above: an image link is not counted out in this panel (owner
   * request, 2026-12-04 — a signed CDN address is longer than 500 characters and the form has no
   * business cutting it off mid-character). The gateway keeps its `maxLength: 500` and answers a longer
   * one with `400` and `errors[]`, which is a sentence the manager reads under the row anyway.
   */
  it('does not count the characters of an image link', () => {
    const long = 'https://cdn.example/'.padEnd(productLimits.link * 3, 'a')

    expect(productFormSchema.safeParse({ ...valid(), mainImage: long }).success).toBe(true)
    expect(productFormSchema.safeParse({ ...valid(), gallery: [{ value: long }] }).success).toBe(true)
    // Required stays required, however short the link is.
    expect(productFormSchema.safeParse({ ...valid(), mainImage: '   ' }).success).toBe(false)
  })

  /**
   * The contract caps the gallery at twenty links; the form reaches that ceiling by adding rows, so the
   * rule a test can hold is the one the manager does see: a repeated link is refused on the row that
   * repeats. The ceiling itself is enforced by the «Добавить ссылку» button, which stops existing there.
   */
  it('refuses a link the gallery already has', () => {
    const result = productFormSchema.safeParse({
      ...valid(),
      gallery: [{ value: 'https://cdn.example/1.jpg' }, { value: '  https://cdn.example/1.jpg  ' }],
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find((one) => one.message === copy.errors.duplicateLink)
      expect(issue?.path).toEqual(['gallery', 1, 'value'])
    }
  })

  /** A blank row is still being typed, so it collides with nothing. */
  it('lets two blank gallery rows stand side by side', () => {
    expect(
      productFormSchema.safeParse({ ...valid(), gallery: [{ value: '' }, { value: ' ' }] }).success,
    ).toBe(true)
  })

  it('accepts ten variants and refuses an eleventh', () => {
    const rows = (n: number) =>
      Array.from({ length: n }, (_, index) => ({
        sku: `SKU-${index}`,
        volumeMl: String(index + 1),
        price: '100',
        active: true,
      }))

    expect(
      productFormSchema.safeParse({ ...valid(), variants: rows(productLimits.variantsMax) }).success,
    ).toBe(true)

    const result = productFormSchema.safeParse({ ...valid(), variants: rows(productLimits.variantsMax + 1) })
    expect(result.success).toBe(false)
    if (!result.success) {
      // The copy carries a `{max}` placeholder. Shown verbatim it would read «Не больше {max}
      // вариантов», so the number is filled in where the message is built.
      expect(result.error.issues.map((issue) => issue.message)).toContain(
        copy.errors.variantsMax.replace('{max}', String(productLimits.variantsMax)),
      )
    }
  })
})

describe('product form — the variant rows', () => {
  it.each(['', 'ИРИС 30', 'sku/30', 'sku é', 'a'.repeat(65)] as const)(
    'refuses the article «%s»',
    (sku) => {
      const result = productFormSchema.safeParse({
        ...valid(),
        variants: [{ sku, volumeMl: '30', price: '1800', active: true }],
      })

      expect(result.success).toBe(false)
    },
  )

  it.each(['30.0', '30,5', '-30', '0', 'abc', ''] as const)('refuses the volume «%s»', (volumeMl) => {
    const result = productFormSchema.safeParse({
      ...valid(),
      variants: [{ sku: 'IRIS-30', volumeMl, price: '1800', active: true }],
    })

    expect(result.success).toBe(false)
  })

  it('accepts a volume of one millilitre', () => {
    expect(
      productFormSchema.safeParse({
        ...valid(),
        variants: [{ sku: 'IRIS-1', volumeMl: '1', price: '100', active: true }],
      }).success,
    ).toBe(true)
  })

  it.each(['0', '0.001', ',5', '1800.999', 'сто', ''] as const)('refuses the price «%s»', (price) => {
    const result = productFormSchema.safeParse({
      ...valid(),
      variants: [{ sku: 'IRIS-30', volumeMl: '30', price, active: true }],
    })

    expect(result.success).toBe(false)
  })

  /** A comma is what a Ukrainian keyboard gives, and a cent is the smallest thing that can be ordered. */
  it.each(['1800', '1800,50', '0.01', '1 200,99'.replace(' ', '')] as const)('accepts the price «%s»', (p) => {
    expect(
      productFormSchema.safeParse({
        ...valid(),
        variants: [{ sku: 'IRIS-30', volumeMl: '30', price: p, active: true }],
      }).success,
    ).toBe(true)
  })

  /** The collision is reported on the row that repeats, so the manager sees *which* one. */
  it('refuses two rows with the same article and names the second row', () => {
    const result = productFormSchema.safeParse({
      ...valid(),
      variants: [
        { sku: 'IRIS-30', volumeMl: '30', price: '1800', active: true },
        { sku: 'iris-30', volumeMl: '50', price: '2600', active: true },
      ],
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find((one) => one.message === copy.errors.duplicateSku)
      expect(issue?.path).toEqual(['variants', 1, 'sku'])
    }
  })

  it('refuses two rows with the same volume and names the second row', () => {
    const result = productFormSchema.safeParse({
      ...valid(),
      variants: [
        { sku: 'IRIS-A', volumeMl: '30', price: '1800', active: true },
        { sku: 'IRIS-B', volumeMl: '30', price: '2600', active: true },
      ],
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find((one) => one.message === copy.errors.duplicateVolume)
      expect(issue?.path).toEqual(['variants', 1, 'volumeMl'])
    }
  })
})

describe('product form → request body', () => {
  /**
   * The body is the contract's, which means numbers rather than strings. A `"30"` sent as a string
   * would be answered `400` and the manager would see a form error with nothing wrong in it.
   */
  it('turns the typed strings into the contract’s numbers', () => {
    const body = toCreateRequest({
      ...valid(),
      variants: [
        { sku: ' IRIS-30 ', volumeMl: '30', price: '1800,50', active: true },
        { sku: 'IRIS-50', volumeMl: '50', price: '2600', active: false },
      ],
    })

    expect(body.variants).toEqual([
      { sku: 'IRIS-30', volumeMl: 30, price: 1800.5, active: true },
      { sku: 'IRIS-50', volumeMl: 50, price: 2600, active: false },
    ])
  })

  /**
   * A blank optional field is **left out** rather than sent as `""` or `[` `]`: the saved product must
   * not carry an empty description or an empty gallery the manager never typed.
   */
  it('leaves out the optional fields that were left blank', () => {
    const body = toCreateRequest({
      ...valid(),
      description: '   ',
      gallery: [{ value: '' }, { value: '  ' }],
    })

    expect(body).not.toHaveProperty('description')
    expect(body).not.toHaveProperty('gallery')
  })

  it('keeps the optional fields that were filled, and trims them', () => {
    const body = toCreateRequest({
      ...valid(),
      name: '  Ночной ирис  ',
      description: '  Ирис и древесина.  ',
      gallery: [{ value: 'https://cdn.example/1.jpg' }, { value: '  ' }, { value: 'https://cdn.example/2.jpg' }],
    })

    expect(body.name).toBe('Ночной ирис')
    expect(body.description).toBe('Ирис и древесина.')
    // An order the manager arranged, with the blank row dropped and nothing else moved.
    expect(body.gallery).toEqual(['https://cdn.example/1.jpg', 'https://cdn.example/2.jpg'])
  })

  it('sends exactly the fields the contract asks for and no others', () => {
    expect(Object.keys(toCreateRequest(valid())).sort()).toEqual([
      'brand',
      'gender',
      'mainImage',
      'name',
      'scentFamilies',
      'variants',
    ])
  })
})
