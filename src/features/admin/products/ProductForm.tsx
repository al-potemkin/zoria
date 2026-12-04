import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import type { Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input, fieldGapClass, fieldLabelClass, fieldMessageClass } from '@/components/ui/Input'
import { ProductImage } from '@/components/ui/ProductImage'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { strings } from '@/lib/strings'
import type { ProductDto } from './api'
import { applyProductFieldErrors } from './formErrors'
import { toFormValues } from './mappers'
import { useProductCreate, useProductUpdate } from './queries'
import {
  buildSku,
  emptyProductForm,
  genderValues,
  productEditFormSchema,
  productLimits,
  productFormSchema,
  scentValues,
  toCreateRequest,
  toUpdateRequest,
  type ProductForm,
} from './schema'
import { useGeneratedSku } from './useGeneratedSku'

const copy = strings.admin.products
const form = strings.admin.products.form

/** The limit sentence of a text field, from the same number the schema validates against. */
const limit = (max: number): string => form.limit.replace('{max}', String(max))

/**
 * The product form (requirements, "Product form"): the contract's fields, in the contract's order,
 * with the contract's limits. Opened empty it creates a perfume (`POST /api/products`); opened on a
 * record it edits one (`PUT /api/products/{id}`, owner request, 2026-12-04: «Добавь функционал
 * редактирования товара») — one component, because the fields, their order and their limits are the
 * same question either way, and two forms would start to disagree about them.
 *
 * The dialog scrolls and its buttons do not (`ConfirmDialog`'s `wide` mode): the form is longer than
 * most windows, and a person who has just written a description must reach «Сохранить» without hunting
 * for it.
 *
 * There is deliberately no `<form>` element, so `Enter` inside a field does not create a perfume. With
 * fourteen checkboxes and up to ten rows, one stray `Enter` in the middle of the screen would submit a
 * product nobody finished writing. The one way in is the button.
 */
export function ProductFormDialog({
  product,
  onClose,
  onSaved,
}: {
  /** The perfume being edited. Absent means one that does not exist yet. */
  product?: ProductDto
  onClose: () => void
  /** Called with what the server answered, because the panel decides what it means (see `ProductsPage`). */
  onSaved: (product: ProductDto) => void
}) {
  const editing = product !== undefined
  const create = useProductCreate()
  const update = useProductUpdate()
  const [formError, setFormError] = useState<string | null>(null)

  const rhf = useForm<ProductForm>({
    // One schema per question. A perfume that exists is saved **without** its volumes — the contract's
    // `PUT` has none and the rows are not rendered (see the section below) — so the edit is validated by
    // `productEditFormSchema`, which stops where the rendered fields stop: the create form's «at least one
    // volume, with an article» would refuse a save with a message that has no field to stand under. The
    // cast is the two shapes of one form: `defaultValues` always carries the starting row, the edit
    // schema never looks inside it.
    resolver: editing
      ? (zodResolver(productEditFormSchema) as unknown as Resolver<ProductForm>)
      : zodResolver(productFormSchema),
    // One field is deliberately not filled in from the record: the variant rows. The contract's edit
    // body has no variants in it, so the section is not rendered below rather than rendered and thrown
    // away.
    defaultValues: product ? toFormValues(product) : emptyProductForm(),
  })
  const variants = useFieldArray({ control: rhf.control, name: 'variants' })
  const gallery = useFieldArray({ control: rhf.control, name: 'gallery' })
  const mainImage = useWatch({ control: rhf.control, name: 'mainImage' })
  const { errors } = rhf.formState

  function submit() {
    setFormError(null)
    void rhf.handleSubmit((values) => {
      // `toCreateRequest` / `toUpdateRequest` are the only place a string becomes a number and a blank
      // field disappears. `productFormSchema` is the one definition of "allowed to be sent", so the
      // guard and the messages on the fields cannot disagree (requirements, "Validation").
      const send: Promise<ProductDto> = editing
        ? // The id is the one the panel loaded this record with, and the card only offers the way in when
          // the record carries it (see `ProductCardDialog`), so an edit is never sent to an empty segment.
          update.mutateAsync({ productId: product.id ?? '', body: toUpdateRequest(values) })
        : create.mutateAsync(toCreateRequest(values))
      void send
        .then((saved) => onSaved(saved))
        .catch((error: Error) => setFormError(applyProductFieldErrors(rhf.setError, error).message))
    })()
  }

  return (
    <ConfirmDialog
      wide
      onClose={onClose}
      title={editing ? form.editTitle : form.title}
      confirmLabel={editing ? form.editConfirm : form.submit}
      busy={create.isPending || update.isPending}
      footer={
        // Reserved whether or not there is a failure: the buttons must not move when the sentence that
        // explains why nothing was created arrives.
        <p role="alert" className="min-h-6 py-1 text-sm text-danger">
          {formError ?? ''}
        </p>
      }
      onConfirm={submit}
    >
      <div className="mt-5 flex flex-col gap-5">
        <Input
          label={form.name}
          maxLength={productLimits.name}
          hint={limit(productLimits.name)}
          error={errors.name?.message}
          {...rhf.register('name')}
        />
        <Input
          label={form.brand}
          maxLength={productLimits.brand}
          hint={limit(productLimits.brand)}
          error={errors.brand?.message}
          {...rhf.register('brand')}
        />
        <Textarea
          label={form.description}
          maxLength={productLimits.description}
          hint={limit(productLimits.description)}
          error={errors.description?.message}
          {...rhf.register('description')}
        />

        <Select
          label={form.gender}
          error={errors.gender?.message}
          // The list opens under the box and never above it (owner request): this field sits in the
          // middle of a long form, and a menu that flips up covers the description it was chosen from.
          className="picker-below"
          {...rhf.register('gender')}
        >
          {genderValues.map((value) => (
            <option key={value} value={value}>
              {strings.genders[value]}
            </option>
          ))}
        </Select>

        {/* The fourteen families of the contract's enum as checkboxes, because they are flags that may
            each be on, not a choice of one. A `<fieldset>` says «Тип аромата» once and then the state of
            each box; fourteen loose checkboxes would say nothing about belonging together.

            `min-h-9` and `gap-x-4` (owner request, 2026-12-04): at 44 px per box and 20 px between them
            this group was six lines tall in a form that already runs past a screen, and a family name is
            short enough to read at 36 px. `pointer-coarse:` gives the 44 px back wherever the finger is
            the input — the compact measure is for a mouse, not a requirement about touch targets. */}
        <fieldset>
          <legend className="text-xs uppercase tracking-[0.2em] text-muted">{form.scents}</legend>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0">
            {scentValues.map((value) => (
              <label
                key={value}
                className="flex min-h-9 cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-11"
              >
                <input
                  {...rhf.register('scents')}
                  type="checkbox"
                  value={value}
                  className="h-4 w-4 shrink-0 accent-accent"
                />
                {strings.scents[value]}
              </label>
            ))}
          </div>
          {/* A required array is an error when empty (requirements, "Validation"). Where react-hook-form
              puts the message of a whole array depends on the resolver's shape of the field, so both
              places are read — see `arrayMessage`. */}
          <p
            className={`min-h-[1.3125rem] pt-1 ${arrayMessage(errors.scents) ? 'text-sm text-danger' : ''}`}
          >
            {arrayMessage(errors.scents) ?? ''}
          </p>
        </fieldset>

        {/* Field and photograph in one row where there is room for both (requirements, "Product form"):
            below that the row becomes a column and the preview keeps its size, because the preview is
            worth as much as the box it is typed in. */}
        <div className="flex flex-wrap items-start gap-5">
          <div className="min-w-56 flex-1">
            <Input
              label={form.mainImage}
              hint={form.linkHint}
              error={errors.mainImage?.message}
              {...rhf.register('mainImage')}
            />
          </div>
          <ProductPreview src={mainImage} />
        </div>

        <section className="border-t border-sand pt-5">
          <h3 className="font-serif text-xl">{form.gallery}</h3>
          <ul className="mt-3 flex flex-col gap-4">
            {gallery.fields.map((row, index) => (
              <li key={row.id} className="flex flex-wrap items-start gap-2">
                <div className="min-w-56 flex-1">
                  <Input
                    label={form.galleryItem.replace('{n}', String(index + 1))}
                    hint={form.linkHint}
                    error={errors.gallery?.[index]?.value?.message}
                    {...rhf.register(`gallery.${index}.value`)}
                  />
                </div>
                {/* The order saved here is the order the storefront shows (requirements, "Reorder the
                    gallery"), so the arrows are part of the data, not a nicety. Each is disabled where
                    it could only do nothing: a list that jumps from the first row to the last is a
                    surprise nobody asked for. */}
                <RowControl>
                  <RowArrow
                    direction="up"
                    disabled={index === 0}
                    onClick={() => gallery.move(index, index - 1)}
                  />
                  <RowArrow
                    direction="down"
                    disabled={index === gallery.fields.length - 1}
                    onClick={() => gallery.move(index, index + 1)}
                  />
                  <button
                    type="button"
                    onClick={() => gallery.remove(index)}
                    aria-label={form.aria.removeImage}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-danger focus-visible:text-danger"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </RowControl>
              </li>
            ))}
          </ul>

          {/* Not there at all once the contract's twenty links are reached, rather than a dead button at
              the bottom of a long list. */}
          {gallery.fields.length < productLimits.galleryMax ? (
            <Button
              type="button"
              variant="ghost"
              className="mt-3"
              onClick={() => gallery.append({ value: '' })}
            >
              <Plus size={16} aria-hidden="true" />
              {form.galleryAdd}
            </Button>
          ) : null}

          {arrayMessage(errors.gallery) ? (
            <p role="alert" className="pt-1 text-sm text-danger">
              {arrayMessage(errors.gallery)}
            </p>
          ) : null}
        </section>

        {/* A perfume that exists is not edited by rewriting its volumes: the contract's `PUT` carries no
            variants, and an article is a warehouse label — a volume is created and changed through its own
            two endpoints, from the card (`EditVariantDialog`, `AddVariantDialog`). So the section below is
            not rendered while editing, and what stands in its place says where the volumes went instead of
            leaving a hole the manager has to explain on their own. */}
        {editing ? (
          <section className="border-t border-sand pt-5">
            <h3 className="font-serif text-xl">{form.variants}</h3>
            <p className="mt-3 max-w-prose text-sm text-muted">{form.variantsInCard}</p>
          </section>
        ) : (
          <section className="border-t border-sand pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <h3 className="font-serif text-xl">{form.variants}</h3>
              {variants.fields.length >= productLimits.variantsMax ? (
                // Stated rather than implied by a dead control: the manager is one row short of the
                // ceiling and should not have to guess why the button they want has stopped working.
                <p className="text-xs text-muted">
                  {form.errors.variantsMax.replace('{max}', String(productLimits.variantsMax))}
                </p>
              ) : null}
            </div>

            <ul className="mt-3 flex flex-col gap-4">
              {variants.fields.map((row, index) => (
                // `row.id` and not the index: a row keeps its identity while it exists, so removing one
                // from the middle does not move a half-typed price into the volume beside it — and does not
                // move the memory of which article was written by hand.
                <VariantRow
                  key={row.id}
                  rhf={rhf}
                  index={index}
                  canRemove={variants.fields.length > 1}
                  onRemove={() => variants.remove(index)}
                />
              ))}
            </ul>

            <Button
              type="button"
              variant="ghost"
              className="mt-3"
              onClick={() => variants.append({ sku: '', volumeMl: '', price: '', active: true })}
              disabled={variants.fields.length >= productLimits.variantsMax}
            >
              <Plus size={16} aria-hidden="true" />
              {form.variantsAdd}
            </Button>

            {/* «Артикул и объём нельзя изменить после создания» is the contract's rule for the edit form; it
                is said here too, because this is where a manager chooses the article they will not be able
                to fix. */}
            <p className="pt-2 text-xs text-muted">{form.variantsHint}</p>

            {arrayMessage(errors.variants) ? (
              <p role="alert" className="pt-1 text-sm text-danger">
                {arrayMessage(errors.variants)}
              </p>
            ) : null}
          </section>
        )}
      </div>
    </ConfirmDialog>
  )
}

/**
 * The message a field array carries **as a whole** (too few rows, too many, nothing selected) as
 * opposed to the message of one row.
 *
 * Where react-hook-form puts the first depends on how the resolver described the array — `root` for
 * some shapes, the entry itself for others — and the two are not distinguishable from the outside
 * without a cast. Reading both is one line; picking one and finding out in production that a message
 * never shows is worse.
 */
function arrayMessage(entry: unknown): string | undefined {
  if (!entry || typeof entry !== 'object') return undefined
  const shape = entry as { message?: unknown; root?: { message?: unknown } }
  const message = typeof shape.message === 'string' ? shape.message : undefined
  const root = typeof shape.root?.message === 'string' ? shape.root.message : undefined
  return message ?? root
}

/**
 * One variant: the article, the volume, the price, the flag, and the way to throw the row away.
 *
 * A component rather than four inputs in a `<li>` because a row owns a question: is this article still
 * the generated one? That is a piece of memory per row, and the row is keyed by `row.id` so the memory
 * stays with the row when another one is removed.
 *
 * The layout is a grid and not a wrapping flex row (owner request, 2026-12-04): with `items-end`, an
 * error appearing under one number moved every control beside it, and the «Активен» box floated at the
 * height of a message line. So every cell is a field of the same three parts — label, box, reserved line
 * — and they are aligned at the top, which is the only edge they can all agree on. On a phone the article
 * takes the whole first line and the two numbers share the second.
 */
function VariantRow({
  rhf,
  index,
  canRemove,
  onRemove,
}: {
  rhf: ReturnType<typeof useForm<ProductForm>>
  index: number
  canRemove: boolean
  onRemove: () => void
}) {
  const { register, control, setValue } = rhf
  const rowErrors = rhf.formState.errors.variants?.[index]

  // The article is generated from what the manager has already typed twice, and only until they write
  // one themselves — see `useGeneratedSku`. `useWatch` on this row's volume, because the volume is the
  // third word of the article and the row is where it is typed.
  const volume = useWatch({ control, name: `variants.${index}.volumeMl` })
  const brand = useWatch({ control, name: 'brand' })
  const name = useWatch({ control, name: 'name' })
  const generated = buildSku(brand, name, volume)

  const write = useCallback(
    (sku: string) => setValue(`variants.${index}.sku`, sku),
    [setValue, index],
  )
  const stopGenerating = useGeneratedSku(generated, write)

  const skuField = register(`variants.${index}.sku`)

  return (
    <li className="grid grid-cols-2 gap-x-3 sm:grid-cols-[minmax(0,1fr)_7rem_8rem_auto]">
      <div className="col-span-2 sm:col-span-1">
        <Input
          label={form.variant.sku}
          maxLength={productLimits.sku}
          error={rowErrors?.sku?.message}
          {...skuField}
          onChange={(event) => {
            // Everything typed into this box is an article somebody means, from here to the end.
            stopGenerating()
            skuField.onChange(event)
          }}
        />

        {/* Under the article rather than beside the price (owner request, 2026-12-04): the flag belongs
            to the variant as a whole, and standing between «Цена» and the bin it read as one more thing
            in the row of numbers. */}
        <label className="-mt-1.5 flex min-h-9 cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-11">
          <Controller
            control={control}
            name={`variants.${index}.active`}
            render={({ field }) => (
              <input
                type="checkbox"
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                className="h-4 w-4 shrink-0 accent-accent"
              />
            )}
          />
          {form.variant.active}
        </label>
      </div>

      <div>
        <Input
          // `.input-plain-number` takes the spin buttons away (see `index.css`); `inputMode` stays,
          // because it is the thing that actually asks a phone for a keypad.
          className="input-plain-number"
          type="number"
          inputMode="numeric"
          label={form.variant.volume}
          error={rowErrors?.volumeMl?.message}
          {...register(`variants.${index}.volumeMl`)}
        />
      </div>

      <div>
        <Input
          className="input-plain-number"
          type="number"
          // `0.01` because `step` is what the browser lets through in a number box, and this
          // contract is two decimals — `0.1` would accept a tenth.
          step="0.01"
          inputMode="decimal"
          label={form.variant.price}
          error={rowErrors?.price?.message}
          {...register(`variants.${index}.price`)}
        />
      </div>

      {/* Next to the price, at the end of the row it destroys, and not under it: on a phone the row
          becomes two lines and a bin in the second one points at nothing. */}
      <RowControl className="max-sm:col-start-2">
        <button
          type="button"
          onClick={onRemove}
          // The row holding the only variant cannot be removed: the form's rule («at least one
          // volume») is shown, not only written out after the fact.
          disabled={!canRemove}
          aria-label={form.aria.removeVariant}
          className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-danger focus-visible:text-danger disabled:opacity-40"
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </RowControl>
    </li>
  )
}

/**
 * A control that belongs to a field row but is not a field — an arrow, a bin. It borrows a field's three
 * parts (label, control, reserved message line, the constants `Input` exports) with the two text parts
 * invisible, and that is how it lands on the same line as the boxes it acts on: the alignment is the
 * layout's own, so it holds when the row wraps and when a message line is added or taken away.
 */
function RowControl({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col ${fieldGapClass} ${className}`}>
      {/* Not empty: a span with no content has no line to occupy, and the whole point of it is the line. */}
      <span className={`${fieldLabelClass} invisible`} aria-hidden="true">
        {'\u00A0'}
      </span>
      <div className="flex gap-2">{children}</div>
      <span className={fieldMessageClass} aria-hidden="true" />
    </div>
  )
}

/**
 * One arrow of a reorderable row. Its own component because an arrow that means nothing to a screen
 * reader is the usual accessibility bug of this exact pattern: the icon says «up», the button has to
 * say what moves where.
 */
function RowArrow({
  direction,
  disabled,
  onClick,
}: {
  direction: 'up' | 'down'
  disabled: boolean
  onClick: () => void
}) {
  const Icon = direction === 'up' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={direction === 'up' ? form.aria.moveUp : form.aria.moveDown}
      className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-ink focus-visible:text-ink disabled:opacity-40"
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  )
}

/**
 * The preview, and the warning a failed load brings with it.
 *
 * The requirement is explicit: a preview that will not load is **a warning, not a block**. So the
 * picture is only ever a picture — `mainImage` is a required URL and nothing here re-reads it to
 * decide whether the button works. The sentence says what the frame cannot: a box with a crossed-out
 * icon is a guess about whether the address is wrong or the server is, and the sentence is not a guess.
 *
 * No `key` is needed to try again: `ProductImage` remembers a failure **for the address that failed**,
 * so a retyped link is a new attempt and the old warning leaves with the old address.
 */
function ProductPreview({ src }: { src: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  return (
    <div className="w-32 shrink-0">
      {/* The same label style as the field beside it, so the picture reads as the answer to the box,
          not as a decoration under it. */}
      <p className="text-xs uppercase tracking-[0.2em] text-muted">{copy.columns.image}</p>
      <ProductImage
        src={src || null}
        alt=""
        ratio="square"
        className="mt-1.5"
        onError={() => setFailedSrc(src)}
      />
      {/* The sentence only ever when a load actually failed (owner request, 2026-12-04): the reserved
          block under the preview was a strip of nothing half as tall as the picture, and it was read
          aloud by a screen reader on every arrival. A failure still says itself in the same words — it
          simply takes the space with the warning instead of holding it all day. */}
      {src !== '' && failedSrc === src ? (
        <p className="pt-1.5 text-xs text-muted">{form.imageWarning}</p>
      ) : null}
    </div>
  )
}
