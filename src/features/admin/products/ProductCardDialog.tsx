import { useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { Skeleton } from '@/components/ui/Skeleton'
import { Button } from '@/components/ui/Button'
import { AddVariantDialog, EditVariantDialog } from '@/features/admin/products/VariantDialog'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'
import { productDetailOptions } from './queries'
import type { ProductDto, VariantDto } from './api'
import {
  noLastRowRuleClass,
  tdActionsClass,
  tdClass,
  tdNumberClass,
  thClass,
} from '@/features/admin/table-styles'
import { useQuery } from '@tanstack/react-query'

const copy = strings.admin.products

/**
 * The product card: the record behind a row, and the place that record's volumes are written.
 *
 * It exists because the table cannot hold what a product is. «Варианты» is one number, «Название» is
 * one line, and a manager deciding whether to hide a perfume wants the description, the scent families
 * and the list of volumes with their prices first. Requirements name the same window.
 *
 * It shows the product as the one-product endpoint answers it (`GET /api/products/{id}`) and offers the
 * one thing the contract lets this panel change about a listing: its variants — a price, an active flag,
 * another volume. Everything else the card prints is a record it does not change, so the dialog's own
 * primary button is still none: `confirmLabel={null}`, «Закрыть» is what it offers, and the way into the
 * edit form arrives through `actions`, on the record's side of the footer (see `ConfirmDialog`).
 *
 * The variant dialogs open **beside** this one rather than inside it. They are the same z-layer and
 * mounted later, so they cover the card and the card does not become a dialog inside a dialog.
 */
export function ProductCardDialog({
  productId,
  hint,
  onEdit,
  onClose,
}: {
  productId: string
  /** A sentence the card owes the manager on arrival — see `ProductsPage`'s `card` state. */
  hint?: string | null
  /** Opens the edit form of this product. Optional because the card is also rendered where the panel
   *  has no edit (it never was a requirement that a record be readable from nowhere). */
  onEdit?: (productId: string) => void
  onClose: () => void
}) {
  const detail = useQuery(productDetailOptions(productId))
  const showError = detail.error ? toAppError(detail.error) : null
  const product = detail.data

  /** The variant whose dialog is open, and whether the open one is the request for a new volume. */
  const [editing, setEditing] = useState<VariantDto | null>(null)
  const [adding, setAdding] = useState(false)

  return (
    <>
      <ConfirmDialog
        wide
        onClose={onClose}
        title={product?.name || copy.card.fallbackTitle}
        confirmLabel={null}
        rejectLabel={copy.card.close}
        // The way into `PUT /api/products/{id}` (owner request, 2026-12-04: «Добавь функционал
        // редактирования товара»). It is here rather than on the row of the table because this window is
        // where a manager reads the fields they are about to change, and the row's action column is
        // measured to the pixel: a third button in it would widen a table that four columns of numbers
        // depend on. `ConfirmDialog` keeps the record's own decisions on the left and «Закрыть» pinned to
        // the right edge, so this button never moves.
        actions={
          // The id is part of the condition for the same reason a row whose `active` never arrived gets
          // no action button at all: without it there is nothing to `PUT` to, and a button that would
          // send the browser to `/api/products/` (an empty path segment) is worse than no button.
          product?.id && onEdit ? (
            <Button
              variant="secondary"
              className="min-h-9! px-4 text-sm pointer-coarse:min-h-11!"
              onClick={() => onEdit(productId)}
            >
              {copy.card.edit}
            </Button>
          ) : null
        }
      >
        {hint ? (
          // `role="status"`: the card opens on its own after a save, and a sentence inside a window nobody
          // clicked open has to be said aloud, not only shown.
          <p role="status" className="mt-4 text-sm text-ink">
            {hint}
          </p>
        ) : null}

        {showError ? (
          // A `404` here is the requirement's own case — "an object the manager was told about is
          // gone" — and the panel's answer is the sentence about refreshing, not an empty window.
          <ErrorState
            topRule={false}
            message={showError.message}
            traceId={showError.traceId}
            onRetry={() => void detail.refetch()}
          />
        ) : null}

        {detail.isPending ? (
          <div className="mt-5 space-y-3" aria-hidden="true">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : null}

        {product ? (
          <ProductFields
            product={product}
            onEdit={setEditing}
            onAdd={() => setAdding(true)}
          />
        ) : null}
      </ConfirmDialog>

      {/* Both dialogs write, and both are handed the product this card is showing — the article and the
          volume of an existing variant are read from it, and the list of volumes a new one may not
          repeat. When a write succeeds the cache holds the answer, so the card underneath is already the
          new one by the time this dialog closes. */}
      {product && editing ? (
        <EditVariantDialog product={product} variant={editing} onClose={() => setEditing(null)} />
      ) : null}

      {product && adding ? <AddVariantDialog product={product} onClose={() => setAdding(false)} /> : null}
    </>
  )
}

/**
 * The record itself.
 *
 * A `<dl>` for the general fields and a table for the variants, because they are different shapes of
 * the same answer: a field is one value, a variant is a row of four that must be read across. The
 * labels are the form's labels — «Бренд» in a dialog and «Бренд» in a form are one thing, and naming
 * them twice in two modules is how they start to disagree.
 *
 * Every value is what the endpoint sent or the em dash. `Price` is the one formatter (AGENTS.md §5),
 * so a variant's price here is spelled exactly as it is on the storefront.
 *
 * The variant list is also where the two writes live: a button per row («Изменить» — its price and flag)
 * and one under the table for a volume the perfume does not have yet. They are here rather than on the
 * row of the table because a variant is not a row of that table: it has no page, no filter, no status.
 */
function ProductFields({
  product,
  onEdit,
  onAdd,
}: {
  product: ProductDto
  onEdit: (variant: VariantDto) => void
  onAdd: () => void
}) {
  const scents = Array.isArray(product.scentFamilies) ? product.scentFamilies : []
  const variants = Array.isArray(product.variants) ? product.variants : []

  return (
    <div className="mt-5">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <Detail term={copy.columns.brand} value={product.brand} />
        <Detail
          term={copy.form.gender}
          // A value the app does not know is printed as sent: the manager reads what the backend
          // calls this perfume rather than an em dash over a label they cannot check.
          value={product.gender ? (strings.genders[product.gender as keyof typeof strings.genders] ?? product.gender) : null}
        />
        <Detail
          term={copy.form.scents}
          value={
            scents.length > 0
              ? scents
                  .map((scent) => strings.scents[scent as keyof typeof strings.scents] ?? scent)
                  .join(', ')
              : null
          }
        />
        <Detail
          term={copy.columns.status}
          value={copy.status[product.active === null || product.active === undefined ? 'unknown' : product.active ? 'active' : 'hidden']}
        />
        <Detail
          term={copy.columns.updated}
          value={product.updatedAt ? formatDateTime(product.updatedAt) : null}
        />
      </dl>

      {product.description ? (
        <p className="mt-5 max-w-prose whitespace-pre-line text-sm">{product.description}</p>
      ) : null}

      <div className="mt-7 flex flex-wrap items-baseline justify-between gap-4">
        <h3 className="font-serif text-xl">{copy.form.variants}</h3>
        <Button
          variant="secondary"
          className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
          onClick={onAdd}
        >
          {copy.form.variantsAdd}
        </Button>
      </div>
      {variants.length === 0 ? (
        // Said in words rather than left as an empty block: a table with no rows next to a «Скрыть»
        // button is the difference between "this perfume has no volumes" and "the list did not load".
        <p className="mt-2 text-sm text-muted">{strings.admin.table.empty}</p>
      ) : (
        <table className={`${noLastRowRuleClass} mt-3 w-full border-collapse text-left text-sm`}>
          <thead>
            <tr>
              <th scope="col" className={thClass}>
                {copy.form.variant.sku}
              </th>
              <th scope="col" className={`${thClass} w-24`}>
                {copy.form.variant.volume}
              </th>
              <th scope="col" className={`${thClass} w-28`}>
                {copy.form.variant.price}
              </th>
              <th scope="col" className={`${thClass} w-24`}>
                {copy.form.variant.active}
              </th>
              {/* The column has a name and a screen reader reaches it with the row's cells; the button in
                  it is what the name is for. */}
              <th scope="col" className={thClass}>
                <span className="sr-only">{copy.columns.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => (
              <tr key={variant.sku ?? String(variant.volumeMl)}>
                <td className={`${tdClass} break-all`}>{variant.sku ?? strings.admin.table.notSpecified}</td>
                <td className={tdNumberClass}>
                  {typeof variant.volumeMl === 'number'
                    ? copy.variants.volume.replace('{ml}', String(variant.volumeMl))
                    : strings.admin.table.notSpecified}
                </td>
                <td className={tdNumberClass}>
                  {/* `Price` answers an absent amount in words of its own; nothing here invents one. */}
                  <Price value={variant.price} />
                </td>
                <td className={tdClass}>
                  {/* `undefined` is not `false`: a variant that did not say is not a hidden variant. */}
                  {typeof variant.active === 'boolean'
                    ? variant.active
                      ? copy.form.variant.active
                      : copy.status.hidden
                    : strings.admin.table.notSpecified}
                </td>
                <td className={tdActionsClass}>
                  {/* An article cannot be rewritten and a volume cannot be moved, so what a manager
                      reaches a variant for is its price and whether it is sold (owner request,
                      2026-12-04). Same bordered box as every row action of the three panels. */}
                  <Button
                    variant="secondary"
                    className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
                    onClick={() => onEdit(variant)}
                    // Without an article there is nothing to address: `PATCH` takes the SKU in its path.
                    disabled={typeof variant.sku !== 'string' || variant.sku === ''}
                  >
                    {copy.actions.editVariant}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Detail({ term, value }: { term: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-[0.2em] text-muted">{term}</dt>
      <dd className="mt-1.5">{value || strings.admin.table.notSpecified}</dd>
    </div>
  )
}
