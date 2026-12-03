import { useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { ProductImage } from '@/components/ui/ProductImage'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { strings } from '@/lib/strings'
import type { ProductDto } from './api'
import { applyProductFieldErrors } from './formErrors'
import { useProductCreate } from './queries'
import {
  emptyProductForm,
  genderValues,
  productLimits,
  productFormSchema,
  scentValues,
  toCreateRequest,
  type ProductForm,
} from './schema'

const copy = strings.admin.products
const form = strings.admin.products.form

/** The limit sentence of a text field, from the same number the schema validates against. */
const limit = (max: number): string => form.limit.replace('{max}', String(max))

/**
 * The create-product dialog (requirements, "Product form"): the contract's fields, in the contract's
 * order, with the contract's limits.
 *
 * The dialog scrolls and its buttons do not (`ConfirmDialog`'s `wide` mode): the form is longer than
 * most windows, and a person who has just written a description must reach «Сохранить товар» without
 * hunting for it.
 *
 * There is deliberately no `<form>` element, so `Enter` inside a field does not create a perfume. With
 * fourteen checkboxes and up to ten rows, one stray `Enter` in the middle of the screen would submit a
 * product nobody finished writing. The one way in is the button.
 */
export function ProductCreateDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  /** Called with what the server answered, because the panel decides what it means (see `ProductsPage`). */
  onCreated: (product: ProductDto) => void
}) {
  const create = useProductCreate()
  const [formError, setFormError] = useState<string | null>(null)

  const rhf = useForm<ProductForm>({
    resolver: zodResolver(productFormSchema),
    defaultValues: emptyProductForm(),
  })
  const variants = useFieldArray({ control: rhf.control, name: 'variants' })
  const gallery = useFieldArray({ control: rhf.control, name: 'gallery' })
  const mainImage = useWatch({ control: rhf.control, name: 'mainImage' })
  const { errors } = rhf.formState

  function submit() {
    setFormError(null)
    void rhf.handleSubmit((values) => {
      // `toCreateRequest` is the only place a string becomes a number and a blank field disappears.
      // `productFormSchema` is the one definition of "allowed to be sent", so the guard and the
      // messages on the fields cannot disagree (requirements, "Validation").
      create.mutate(toCreateRequest(values), {
        onSuccess: (product) => onCreated(product),
        onError: (error) => setFormError(applyProductFieldErrors(rhf.setError, error).message),
      })
    })()
  }

  return (
    <ConfirmDialog
      wide
      onClose={onClose}
      title={form.title}
      confirmLabel={form.submit}
      busy={create.isPending}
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
            each box; fourteen loose checkboxes would say nothing about belonging together. */}
        <fieldset>
          <legend className="text-xs uppercase tracking-[0.2em] text-muted">{form.scents}</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-0">
            {scentValues.map((value) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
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
              <li key={row.id} className="flex flex-wrap items-end gap-2">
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
            {variants.fields.map((row, index) => {
              const rowErrors = errors.variants?.[index]
              return (
                // `row.id` and not the index: a row keeps its identity while it exists, so removing one
                // from the middle does not move a half-typed price into the volume beside it.
                <li key={row.id} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1">
                    <Input
                      label={form.variant.sku}
                      maxLength={productLimits.sku}
                      error={rowErrors?.sku?.message}
                      {...rhf.register(`variants.${index}.sku`)}
                    />
                  </div>
                  <div className="w-28">
                    <Input
                      type="number"
                      inputMode="numeric"
                      label={form.variant.volume}
                      error={rowErrors?.volumeMl?.message}
                      {...rhf.register(`variants.${index}.volumeMl`)}
                    />
                  </div>
                  <div className="w-32">
                    <Input
                      type="number"
                      // `0.01` because `step` is what the browser lets through in a number box, and this
                      // contract is two decimals — `0.1` would accept a tenth.
                      step="0.01"
                      inputMode="decimal"
                      label={form.variant.price}
                      error={rowErrors?.price?.message}
                      {...rhf.register(`variants.${index}.price`)}
                    />
                  </div>
                  <label className="mb-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <Controller
                      control={rhf.control}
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
                  <button
                    type="button"
                    onClick={() => variants.remove(index)}
                    // The row holding the only variant cannot be removed: the form's rule («at least one
                    // volume») is shown, not only written out after the fact.
                    disabled={variants.fields.length <= 1}
                    aria-label={form.aria.removeVariant}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-danger focus-visible:text-danger disabled:opacity-40"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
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
      {/* Reserved whether or not anything failed, so a failure cannot push the section below down. */}
      <p role="status" className="min-h-12 pt-1.5 text-xs text-muted">
        {src !== '' && failedSrc === src ? form.imageWarning : ''}
      </p>
    </div>
  )
}
