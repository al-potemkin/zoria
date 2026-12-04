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
  /**
   * `mainImage` and every gallery link: `maxLength: 500` in `CreateProductRequest`. The **form does not
   * enforce it** (owner request, 2026-12-04 — a signed CDN link is longer than that and the panel has no
   * business cutting it off mid-character). The ceiling is not gone, only moved: a link over 500 characters
   * is refused by the gateway with `400` and `errors[]`, which `formErrors.ts` already maps onto the row.
   */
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

/**
 * An image link: required, and of no fixed length — see `productLimits.link` for who counts it.
 * `.trim()` still decides whether it was filled in, so a row of spaces is not a URL.
 */
const imageLink = z
  .string()
  .min(1, copy.errors.required)
  .refine((value) => value.trim() !== '', copy.errors.required)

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

// The snapshot's `pattern` is unanchored (`[A-Za-z0-9._-]+`); "only these characters" is what the
// requirements say, so the form anchors it — an article with a space in it is not a case to discover
// live. Named rather than written inline because the variant dialogs validate it on its own.
const sku = z
  .string()
  .min(1, copy.errors.required)
  .max(productLimits.sku, tooLong(productLimits.sku))
  .regex(/^[A-Za-z0-9._-]+$/, copy.errors.skuPattern)

const variant = z.object({
  sku,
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
const galleryRow = z.object({ value: z.string() })

/**
 * One product, as the panel asks for it. `scents` arrives from checkboxes, so it cannot repeat and no
 * message is written for a case the control does not produce (`uniqueItems: true` on the wire).
 *
 * The object is built in two pieces because the two write requests do not ask the same question: a new
 * perfume arrives with its volumes, an edited one does not carry them at all (the contract's `PUT` has
 * no variants, and the form does not render the rows when it edits). Validating rows that were never
 * on the screen is how an edit form ends up refusing a save with a message the manager cannot see — so
 * `productEditFormSchema` below stops where the rendered fields stop.
 */
const productFieldsSchema = z.object({
  name: text(productLimits.name),
  brand: text(productLimits.brand),
  description: optionalText(productLimits.description),
  gender: z.enum(genderValues, { message: copy.errors.required }),
  scents: z.array(z.enum(scentValues)).min(1, copy.errors.scentsMin),
  mainImage: imageLink,
  /** A row may be blank while it is being typed; `toCreateRequest` drops the blanks. */
  gallery: z.array(galleryRow),
})

/** A repeated link in a storefront gallery is invisible once saved, so the form refuses it — on the row. */
function checkGallery(form: { gallery: { value: string }[] }, context: z.RefinementCtx): void {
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
}

/** The schema of an edit: exactly the fields the form renders (owner request, 2026-12-04). */
export const productEditFormSchema = productFieldsSchema.superRefine(checkGallery)

export const productFormSchema = productFieldsSchema
  .extend({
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
    // refuses.
    checkGallery(form, context)
  })

export type ProductForm = z.infer<typeof productFormSchema>
export type VariantForm = ProductForm['variants'][number]

/**
 * The rules of the three writable fields of a variant, one by one.
 *
 * The create form validates a whole `variants` array at once and needs no access to the pieces; the
 * two dialogs that change **one** variant (the card's «Изменить» and «Новый вариант») ask the very same
 * questions field by field. They ask them here, so a price cannot be a whole number in the form and
 * something else in the dialog.
 */
export const variantFieldRules = { sku, volumeMl: volume, price } as const

/**
 * The first rule one value breaks, in the words written for it — or `null`.
 *
 * A Zod error is a list of issues and the form only ever shows one line under a field, so the first is
 * the one that is read. This lives here rather than in the dialogs for the same reason the rules do: the
 * create form and the dialogs must not disagree about which complaint a value earns.
 */
export function problemOf(rule: z.ZodTypeAny, value: string): string | null {
  const parsed = rule.safeParse(value)
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? null)
}

/**
 * The article of a variant, generated the way the owner asked: `Brand_ProductName_Volume`.
 *
 * A perfume here is named in Russian, and the contract's `pattern` for an SKU is `[A-Za-z0-9._-]+` —
 * a generated article that the form would then reject is worse than no generation at all. So Cyrillic
 * is written out in Latin letters the way a product code is written on a label (`Ночной ирис` →
 * `Nochnoy_iris`), which is the same reading of a Russian word a barcode under it would carry. What is
 * left after that — spaces, commas, an emoji — becomes the separator, because an article is one token.
 *
 * Two names, one volume, the same article: that is the point of it, and it is also why the field stays
 * editable — a catalogue where «Nightingale» and «Night Iris» collide needs a human, not a rule.
 */
export function buildSku(brand: string, name: string, volume: string): string {
  const article = [brand, name, volume]
    .map((part) => toArticle(part))
    .filter((part) => part !== '')
    .join('_')

  return article.slice(0, productLimits.sku)
}

/**
 * One piece of an article: written in Latin letters, one token, no leading or trailing separator.
 * Uppercase is kept where the manager typed it (`Zoria`, not `zoria`) — an article is read out loud.
 */
function toArticle(value: string): string {
  let out = ''
  for (const char of value.trim()) {
    const lower = char.toLowerCase()
    const transliterated = cyrillicToLatin[lower]

    if (transliterated !== undefined) {
      out += char === lower ? transliterated : upperFirst(transliterated)
    } else if (/[a-z0-9]/i.test(char)) {
      out += char
    } else {
      // Any other character is a word boundary, and the manager may have typed three of them in a row.
      out += '_'
    }
  }

  return out.replace(/_+/g, '_').replace(/^_|_$/g, '')
}

const upperFirst = (value: string): string =>
  value === '' ? value : value[0].toUpperCase() + value.slice(1)

/**
 * Russian alphabet → the Latin letters a product code uses. `ъ` and `ь` have no sound of their own and
 * disappear; `ё` is read as `е`, as it is in a passport transliteration.
 */
const cyrillicToLatin: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}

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
 * What the two write requests share: the perfume, without its volumes. `POST` adds `variants` to this;
 * `PUT` sends it as it is (owner request, 2026-12-04: «Добавь функционал редактирования товара»).
 * Written once so the two cannot disagree about a trim, or about whether a blank description is sent as
 * an empty string or not at all.
 */
export type ProductFields = {
  name: string
  brand: string
  gender: Gender
  scentFamilies: ProductForm['scents']
  mainImage: string
  description?: string
  gallery?: string[]
}

/** The perfume part of the form, in the shape both write requests send. */
function sharedFields(form: ProductForm): ProductFields {
  const gallery = form.gallery.map((row) => row.value.trim()).filter((link) => link !== '')

  return {
    name: form.name.trim(),
    brand: form.brand.trim(),
    // A blank optional field is **omitted**, not sent as an empty string, so the saved product does not
    // carry an empty description or an empty gallery the manager never typed.
    ...(blank(form.description) ? {} : { description: form.description.trim() }),
    gender: form.gender,
    scentFamilies: form.scents,
    mainImage: form.mainImage.trim(),
    ...(gallery.length === 0 ? {} : { gallery }),
  }
}

/**
 * Form → `UpdateProductRequest`: the perfume and nothing else. `variants` are absent from the contract
 * — an article is a warehouse label, and a volume is added or changed through its own two endpoints —
 * and `active` is absent too: hiding a perfume is the «Скрыть»/«Активировать» button of the row, which
 * says what it does to the storefront and can answer `409` («no active variants»). A form that quietly
 * saved `active: false` would be a hide nobody confirmed.
 */
export function toUpdateRequest(form: ProductForm): ProductFields {
  return sharedFields(form)
}

/**
 * Form → `CreateProductRequest`. The two things this function adds to `productFields`, both stated:
 * - strings become numbers, and only for fields the schema has already proven numeric;
 * - `active` is always sent for a variant: the checkbox is on the screen, and "what did the form mean"
 *   should not be a question about a default the snapshot leaves open.
 */
export function toCreateRequest(form: ProductForm): ProductFields & {
  variants: { sku: string; volumeMl: number; price: number; active: boolean }[]
} {
  return {
    ...sharedFields(form),
    variants: form.variants.map((row) => ({
      sku: row.sku.trim(),
      volumeMl: Number(row.volumeMl),
      price: Number(row.price.replace(',', '.')),
      active: row.active,
    })),
  }
}
