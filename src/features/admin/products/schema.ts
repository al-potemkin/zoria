import { z } from 'zod'
import { strings } from '@/lib/strings'

/**
 * The product creation form: its shape, its limits and the one function that turns it into a request
 * body. **The form's values are strings** (a field mid-typing is a string, and `«70,5»` is a price a
 * Russian manager types), and `toCreateRequest` is the only place they become the contract's numbers.
 *
 * Every limit below is copied from `docs/backend/openapi/product-service.json`
 * (`CreateProductRequest`, `VariantRequest`); the rules they produce are exercised in `schema.test.ts`
 * in the manner of `stock/validators.test.ts`, so this screen cannot quietly drift away from the
 * gateway. Two of them are deliberately *stricter*
 * than the snapshot, on the owner's instruction to build what `admin-panel-requirements.md` describes
 * (Q24, answered 2026-12-03):
 *
 * - `variants` — the snapshot allows `minItems: 0`; the form requires **1 to 10**. A product with no
 *   variant cannot be ordered, and a perfume with an empty variant list is a mistake, not a state.
 * - `volumeMl` — the snapshot does not make it `required`; the form does. A variant without a volume
 *   cannot be selected on the storefront, cannot be priced per ml, and would arrive in the warehouse
 *   without the one number the stock panel reads.
 *
 * The backend still has the last word: its `400 errors[]` lands on the fields, its `409` is the
 * document's sentence, and nothing here pretends a green form guarantees a `201`.
 */

const copy = strings.admin.products.form

/** Enum values of the catalogue, spelled out here as the contract names them. */
export const genderValues = ['UNISEX', 'WOMEN', 'MEN'] as const
export const scentValues = [
  'AMBER',
  'AROMATIC',
  'GOURMAND',
  'WOODY',
  'GREEN',
  'FLORAL',
  'AQUATIC',
  'SPICY',
  'FRESH',
  'SWEET',
  'FRUITY',
  'FOUGERE',
  'CITRUS',
  'CHYPRE',
] as const

export type Gender = (typeof genderValues)[number]

export const productLimits = {
  name: 200,
  brand: 100,
  description: 4000,
  /** `mainImage` and every gallery link. */
  link: 500,
  galleryMax: 20,
  sku: 64,
  variantsMin: 1,
  variantsMax: 10,
  priceMin: 0.01,
  /** `exclusiveMinimum: 0` in the snapshot, and an integer. */
  volumeMin: 1,
} as const

/** `{max}` is filled in here rather than left for a renderer: Zod shows a string message verbatim. */
const interpolate = (template: string, max: number) => template.replace('{max}', String(max))

const tooLong = (max: number) => interpolate(copy.errors.tooLong, max)
const tooManyVariants = interpolate(copy.errors.variantsMax, productLimits.variantsMax)

/** Required text with the contract's ceiling. No `.trim()` transform: the resolver's input and output stay one type. */
const text = (max: number) =>
  z
    .string()
    .min(1, copy.errors.required)
    .max(max, tooLong(max))
    .refine((value) => value.trim() !== '', copy.errors.required)

const optionalText = (max: number) => z.string().max(max, tooLong(max))

/** `exclusiveMinimum: 0`, whole. */
const volume = z
  .string()
  .regex(/^\d+$/, copy.errors.volumeWhole)
  .refine((value) => Number(value) >= productLimits.volumeMin, copy.errors.volumeWhole)

/** `minimum: 0.01`, two decimals at most, `«70,50»` accepted as `«70.50»`. */
const price = z
  .string()
  .regex(/^\d+([.,]\d{1,2})?$/, copy.errors.priceMin)
  .refine((value) => Number(value.replace(',', '.')) >= productLimits.priceMin, copy.errors.priceMin)

const variant = z.object({
  // The snapshot's `pattern` is unanchored (`[A-Za-z0-9._-]+`); "only these characters" is what the
  // requirements say, so the form anchors it — a SKU with a space in it is not a case to discover live.
  sku: z
    .string()
    .min(1, copy.errors.required)
    .max(productLimits.sku, tooLong(productLimits.sku))
    .regex(/^[A-Za-z0-9._-]+$/, copy.errors.skuPattern),
  volumeMl: volume,
  price,
  active: z.boolean(),
})

/**
 * One gallery link, wrapped in a row.
 *
 * A row rather than a bare string because `useFieldArray` — the hook that gives a list of rows an
 * identity, so removing the second link does not move the third's half-typed URL — works on lists of
 * objects. The wrapper is also where the per-row message lives.
 */
const galleryRow = z.object({ value: optionalText(productLimits.link) })

/**
 * One product, as the panel asks for it. `scents` arrives from checkboxes, so it cannot repeat and no
 * message is written for a case the control does not produce (`uniqueItems: true` on the wire).
 */
export const productFormSchema = z
  .object({
    name: text(productLimits.name),
    brand: text(productLimits.brand),
    description: optionalText(productLimits.description),
    gender: z.enum(genderValues, { message: copy.errors.required }),
    scents: z.array(z.enum(scentValues)).min(1, copy.errors.scentsMin),
    mainImage: text(productLimits.link),
    /** A row may be blank while it is being typed; `toCreateRequest` drops the blanks. */
    gallery: z.array(galleryRow),
    variants: z
      .array(variant)
      .min(productLimits.variantsMin, copy.errors.variantsMin)
      .max(productLimits.variantsMax, tooManyVariants),
  })
  .superRefine((form, context) => {
    // Duplicates are reported on the row that repeats, not on the list: the manager has to see *which*
    // variant collides. The backend answers the same collision with a `409` for the whole request.
    const seenSku = new Map<string, number>()
    const seenVolume = new Map<string, number>()

    form.variants.forEach((row, index) => {
      const sku = row.sku.trim().toLowerCase()
      if (sku !== '') {
        const first = seenSku.get(sku)
        if (first !== undefined) {
          context.addIssue({
            code: 'custom',
            path: ['variants', index, 'sku'],
            message: copy.errors.duplicateSku,
          })
        } else {
          seenSku.set(sku, index)
        }
      }

      const volume = row.volumeMl.trim()
      if (volume !== '') {
        const first = seenVolume.get(volume)
        if (first !== undefined) {
          context.addIssue({
            code: 'custom',
            path: ['variants', index, 'volumeMl'],
            message: copy.errors.duplicateVolume,
          })
        } else {
          seenVolume.set(volume, index)
        }
      }
    })

    // The same argument for the gallery: the requirements name a repeated link as a mistake the form
    // refuses, and a second identical link in a storefront gallery is invisible once saved.
    const seenLink = new Map<string, number>()

    form.gallery.forEach((row, index) => {
      const link = row.value.trim()
      if (link === '') return

      const first = seenLink.get(link)
      if (first !== undefined) {
        context.addIssue({
          code: 'custom',
          path: ['gallery', index, 'value'],
          message: copy.errors.duplicateLink,
        })
      } else {
        seenLink.set(link, index)
      }
    })
  })

export type ProductForm = z.infer<typeof productFormSchema>
export type VariantForm = ProductForm['variants'][number]

/** The form as it opens: one empty variant row, because a product is created with at least one. */
export function emptyProductForm(): ProductForm {
  return {
    name: '',
    brand: '',
    description: '',
    gender: 'UNISEX',
    scents: [],
    mainImage: '',
    gallery: [],
    variants: [{ sku: '', volumeMl: '', price: '', active: true }],
  }
}

const blank = (value: string): boolean => value.trim() === ''

/**
 * Form → `CreateProductRequest`. The three things this function decides, all of them stated:
 * - strings become numbers, and only for fields the schema has already proven numeric;
 * - a blank optional field is **omitted**, not sent as an empty string, so the saved product does not
 *   carry an empty description or an empty gallery the manager never typed;
 * - `active` is always sent for a variant: the checkbox is on the screen, and "what did the form mean"
 *   should not be a question about a default the snapshot leaves open.
 */
export function toCreateRequest(form: ProductForm): {
  name: string
  brand: string
  gender: Gender
  scentFamilies: ProductForm['scents']
  mainImage: string
  variants: { sku: string; volumeMl: number; price: number; active: boolean }[]
  description?: string
  gallery?: string[]
} {
  const gallery = form.gallery.map((row) => row.value.trim()).filter((link) => link !== '')

  return {
    name: form.name.trim(),
    brand: form.brand.trim(),
    ...(blank(form.description) ? {} : { description: form.description.trim() }),
    gender: form.gender,
    scentFamilies: form.scents,
    mainImage: form.mainImage.trim(),
    ...(gallery.length === 0 ? {} : { gallery }),
    variants: form.variants.map((row) => ({
      sku: row.sku.trim(),
      volumeMl: Number(row.volumeMl),
      price: Number(row.price.replace(',', '.')),
      active: row.active,
    })),
  }
}
