import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { Skeleton } from '@/components/ui/Skeleton'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'
import { productDetailOptions } from './queries'
import type { ProductDto } from './api'
import { tdClass, tdNumberClass, thClass } from '@/features/admin/table-styles'
import { useQuery } from '@tanstack/react-query'

const copy = strings.admin.products

/**
 * The product card: the record behind a row, read-only.
 *
 * It exists because the table cannot hold what a product is. «Варианты» is one number, «Название» is
 * one line, and a manager deciding whether to hide a perfume wants the description, the scent families
 * and the list of volumes with their prices first. Requirements name the same window.
 *
 * It shows the product as the one-product endpoint answers it (`GET /api/products/{id}`) and offers
 * nothing to change: the write operations of this panel are the row's — hide, activate — and a dialog
 * that both showed a record and edited it would be a third thing this project has no contract for. So
 * `confirmLabel={null}`: one button, and it is «Закрыть», not «Отмена» (see `ConfirmDialog`).
 */
export function ProductCardDialog({
  productId,
  hint,
  onClose,
}: {
  productId: string
  /** A sentence the card owes the manager on arrival — see `ProductsPage`'s `card` state. */
  hint?: string | null
  onClose: () => void
}) {
  const detail = useQuery(productDetailOptions(productId))
  const showError = detail.error ? toAppError(detail.error) : null
  const product = detail.data

  return (
    <ConfirmDialog
      wide
      onClose={onClose}
      title={product?.name || copy.card.fallbackTitle}
      confirmLabel={null}
      rejectLabel={copy.card.close}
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

      {product ? <ProductFields product={product} /> : null}
    </ConfirmDialog>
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
 */
function ProductFields({ product }: { product: ProductDto }) {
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

      <h3 className="mt-7 font-serif text-xl">{copy.form.variants}</h3>
      {variants.length === 0 ? (
        // Said in words rather than left as an empty block: a table with no rows next to a «Скрыть»
        // button is the difference between "this perfume has no volumes" and "the list did not load".
        <p className="mt-2 text-sm text-muted">{strings.admin.table.empty}</p>
      ) : (
        <table className="mt-3 w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className={thClass}>
                {copy.form.variant.sku}
              </th>
              <th scope="col" className={thClass}>
                {copy.form.variant.volume}
              </th>
              <th scope="col" className={thClass}>
                {copy.form.variant.price}
              </th>
              <th scope="col" className={thClass}>
                {copy.form.variant.active}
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
