/**
 * The two dialogs that write a variant: «Изменить вариант» and «Новый вариант».
 *
 * A perfume is a set of volumes of one scent, and only the volume differs between its variants — which
 * leaves exactly two things an inventory manager may want to change about one: what it costs, and whether
 * it is sold at all. Everything else about a variant *is* its identity: the article is the key the
 * warehouse keeps its stock under, and the volume is the difference between a 30 ml and a 50 ml bottle.
 * So the edit dialog offers those two fields and displays the other two; adding a variant asks for the
 * three things that make one (contract: `POST /api/products/{id}/variants`,
 * `PATCH /api/products/{id}/variants/{sku}` — the article is in the path precisely because it cannot be
 * changed).
 *
 * Both are small, so both are ordinary `ConfirmDialog`s in `form` mode: `Enter` writes, `Esc` leaves, a
 * failure keeps the window open with its sentence above the buttons.
 */
import { useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { adminErrorMessage } from '@/features/admin/errors'
import { useAddVariant, useUpdateVariant } from '@/features/admin/products/queries'
import { buildSku, problemOf, productLimits, variantFieldRules } from '@/features/admin/products/schema'
import { useGeneratedSku } from '@/features/admin/products/useGeneratedSku'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'
import type { ProductDto, VariantDto } from '@/features/admin/products/api'

const form = strings.admin.products.form

/**
 * Changes the price and the active flag of one variant (contract: `PATCH /api/products/{id}/variants/{sku}`,
 * whose request body has exactly these two fields).
 *
 * The flag is the dangerous half: a product without a single active variant leaves the storefront,
 * because the catalogue has no price to show for it. The dialog says so the moment that is what the
 * checkbox would do — and the backend keeps the last word, because it is the one that knows whether the
 * variant sat in an order.
 *
 * The article is in the dialog's title and the volume in its body, both untouchable: they are what makes
 * this bottle itself, and the warehouse keeps its stock under the article.
 */
export function EditVariantDialog({
  product,
  variant,
  onClose,
}: {
  product: ProductDto
  variant: VariantDto
  onClose: () => void
}) {
  const update = useUpdateVariant()
  const [price, setPrice] = useState(typeof variant.price === 'number' ? String(variant.price) : '')
  const [active, setActive] = useState(variant.active !== false)
  const [checked, setChecked] = useState(false)

  const showError = update.error ? toAppError(update.error) : null
  // `variants` is optional on the wire like everything else of this contract; a product that did not
  // send its list has no *last* active variant to speak about, and the dialog does not invent one.
  const siblings = Array.isArray(product.variants) ? product.variants : []
  // `&& !active`: the warning is about the change being made, not about the state the box arrived in.
  // Printed while the checkbox is still ticked, it would tell the manager something is wrong with a
  // product that is simply on sale.
  const isLastActive = variant.active === true && !active && siblings.filter((v) => v.active === true).length === 1
  // A number the manager half-typed is not yet a mistake, so an empty box stays quiet until the button
  // is pressed. Once it has been, every reason not to send is on the screen with the button.
  const problem = problemOf(variantFieldRules.price, price)
  const shownProblem = price === '' && !checked ? null : problem

  function submit(): void {
    setChecked(true)
    const reason = problemOf(variantFieldRules.price, price)
    if (reason !== null || typeof variant.sku !== 'string') return

    update.mutate(
      { productId: product.id ?? '', sku: variant.sku, body: { price: Number(price.replace(',', '.')), active } },
      // `onSuccess` only: a failed write stays on the screen with its sentence, next to the number it is
      // about — the price the manager typed is not thrown away.
      { onSuccess: onClose },
    )
  }

  return (
    <ConfirmDialog
      form
      // The article is the title's companion, not the title: the manager is editing «Nightingale Iris»,
      // and the number that keeps the row honest belongs next to the word in its own voice.
      title={form.variantEdit.title}
      titleNote={variant.sku ?? strings.admin.table.notSpecified}
      confirmLabel={form.variantEdit.confirm}
      busy={update.isPending}
      error={showError ? adminErrorMessage(showError) : null}
      onClose={onClose}
      onConfirm={submit}
    >
      <div className="mt-4 flex flex-col gap-4">
        {/* Which variant this is, and the one number about it that cannot be moved. A read-only input
            would invite a click; this is the same shape the warehouse dialog uses to say «here is the
            position you are acting on». */}
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{form.variant.volume}</dt>
            <dd className="mt-1 tabular-nums">
              {typeof variant.volumeMl === 'number' ? variant.volumeMl : strings.admin.table.notSpecified}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{form.variant.active}</dt>
            <dd className="mt-1">
              {variant.active === undefined
                ? strings.admin.table.notSpecified
                : variant.active
                  ? strings.admin.products.status.active
                  : strings.admin.products.status.hidden}
            </dd>
          </div>
        </dl>

        {/* Said here rather than left to the disabled field: the manager came to change a volume and
            cannot. The way that can is one button away in the card behind this dialog. */}
        <p className="-mt-2 text-xs text-muted">{form.variantEdit.volumeHint}</p>

        <Input
          label={form.variant.price}
          inputMode="decimal"
          autoComplete="off"
          name="price"
          value={price}
          error={shownProblem ?? undefined}
          // Two sentences share this line (the rule the warehouse dialog established): normally the
          // limit of the field, and in its place the warning about what the checkbox is about to do —
          // which is the thing the manager has to read before pressing «Сохранить».
          hint={isLastActive ? form.variantEdit.lastActive : form.variantEdit.hint}
          hintTone={isLastActive ? 'danger' : 'muted'}
          onChange={(event) => setPrice(event.target.value)}
        />

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="h-4 w-4 shrink-0 accent-accent"
          />
          {form.variant.active}
        </label>
      </div>
    </ConfirmDialog>
  )
}

/**
 * Adds a volume to a perfume that is already on sale.
 *
 * The article arrives generated from the brand, the name and this volume — and stays editable, because it
 * is the key the warehouse will store the bottle under and whoever prints the label has to be able to
 * disagree with the generator.
 */
export function AddVariantDialog({ product, onClose }: { product: ProductDto; onClose: () => void }) {
  const add = useAddVariant()
  const [values, setValues] = useState({ sku: '', volumeMl: '', price: '' })
  const [active, setActive] = useState(true)
  const [checked, setChecked] = useState(false)

  const generated = buildSku(product.brand ?? '', product.name ?? '', values.volumeMl)
  const stopGenerating = useGeneratedSku(generated, (sku) => setValues((current) => ({ ...current, sku })))

  const showError = add.error ? toAppError(add.error) : null
  const existing = Array.isArray(product.variants) ? product.variants : []

  const problems = {
    sku: problemOf(variantFieldRules.sku, values.sku) ?? duplicated(existing, 'sku', values.sku),
    volumeMl:
      problemOf(variantFieldRules.volumeMl, values.volumeMl) ?? duplicated(existing, 'volume', values.volumeMl),
    price: problemOf(variantFieldRules.price, values.price),
  }

  function submit(): void {
    setChecked(true)
    if (problems.sku !== null || problems.volumeMl !== null || problems.price !== null) return

    add.mutate(
      {
        productId: product.id ?? '',
        body: {
          sku: values.sku.trim(),
          volumeMl: Number(values.volumeMl),
          price: Number(values.price.replace(',', '.')),
          active,
        },
      },
      { onSuccess: onClose },
    )
  }

  // Before the first «Сохранить» a blank box is not a mistake, it is an empty box; after it, every
  // missing answer is shown at once, so the manager fixes the dialog in one pass.
  const shown = (problem: string | null): string | undefined => (checked ? (problem ?? undefined) : undefined)

  return (
    <ConfirmDialog
      form
      // Whose perfume this is — the dialog is one volume of it, and the manager may have several open.
      title={form.variantAdd.title}
      titleNote={product.name ?? strings.admin.table.notSpecified}
      confirmLabel={form.variantAdd.confirm}
      busy={add.isPending}
      error={showError ? adminErrorMessage(showError) : null}
      onClose={onClose}
      onConfirm={submit}
    >
      <div className="mt-4 flex flex-col gap-4">
        <Input
          label={form.variant.sku}
          maxLength={productLimits.sku}
          autoComplete="off"
          spellCheck={false}
          name="sku"
          value={values.sku}
          error={shown(problems.sku)}
          hint={form.variantAdd.skuHint}
          onChange={(event) => {
            // Typed by hand from now on: a brand corrected halfway through must not rewrite an article
            // that a label was already printed with.
            stopGenerating()
            setValues((current) => ({ ...current, sku: event.target.value }))
          }}
        />

        <div className="flex flex-wrap gap-x-4 gap-y-4">
          <div className="w-28">
            <Input
              label={form.variant.volume}
              inputMode="numeric"
              autoComplete="off"
              name="volumeMl"
              value={values.volumeMl}
              error={shown(problems.volumeMl)}
              onChange={(event) => setValues((current) => ({ ...current, volumeMl: event.target.value }))}
            />
          </div>
          <div className="w-32">
            <Input
              label={form.variant.price}
              inputMode="decimal"
              autoComplete="off"
              name="price"
              value={values.price}
              error={shown(problems.price)}
              onChange={(event) => setValues((current) => ({ ...current, price: event.target.value }))}
            />
          </div>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="h-4 w-4 shrink-0 accent-accent"
          />
          {form.variant.active}
        </label>

        {/* Said before the button, not after the `201`: the manager who has just added a volume will be
            asked about stock the moment a customer tries to buy it, and «Нет в наличии» in the warehouse
            is otherwise a surprise rather than a step. */}
        <p className="text-xs text-muted">{form.variantAdd.stockHint}</p>
      </div>
    </ConfirmDialog>
  )
}

/**
 * A second variant with the article or the volume of an existing one. The contract answers the collision
 * with a `409`, but the manager learns it faster here — in the same words the create form uses.
 */
function duplicated(variants: VariantDto[], field: 'sku' | 'volume', value: string): string | null {
  const entered = value.trim().toLowerCase()
  if (entered === '') return null

  const taken = variants.some((variant) =>
    field === 'sku'
      ? typeof variant.sku === 'string' && variant.sku.toLowerCase() === entered
      : String(variant.volumeMl) === entered,
  )

  return taken ? (field === 'sku' ? form.errors.duplicateSku : form.errors.duplicateVolume) : null
}
