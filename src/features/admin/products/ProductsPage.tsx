import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { PanelHeader } from '@/features/admin/PanelHeader'
import { AdminPager } from '@/features/admin/AdminPager'
import {
  noLastRowRuleClass,
  productsTableClass,
  rowBusyClass,
  rowHiddenClass,
  tableScrollClass,
  tdActionsClass,
  tdClass,
  tdNameClass,
  tdNumberClass,
  thClass,
} from '@/features/admin/table-styles'
import { PAGE_SIZES } from '@/features/admin/products/filters'
import { useProductFilters } from '@/features/admin/products/useProductFilters'
import {
  productDetailOptions,
  useProductActivate,
  useProductHide,
  useProductRowDetail,
  useProductsTable,
} from '@/features/admin/products/queries'
import { ProductCardDialog } from '@/features/admin/products/ProductCardDialog'
import { ProductFormDialog } from '@/features/admin/products/ProductForm'
import type { ProductRow, ProductRowDetail } from '@/features/admin/products/mappers'
import type { ProductDto } from '@/features/admin/products/api'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { NoticeBar } from '@/components/ui/NoticeBar'
import { ProductImage } from '@/components/ui/ProductImage'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Page } from '@/components/layout/Page'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'

const copy = strings.admin.products

/**
 * The products panel (F10a): the storefront's list, with the three operations of a product manager.
 *
 * What lives here: create a perfume, hide one from the storefront, bring it back. What does not: an
 * editor. Changing the name, the price or the volume of a listing is a change to what a customer is
 * reading right now, and the owner's brief keeps it out of this build — the card a row opens is
 * therefore read-only, and there is no pencil anywhere.
 *
 * Two of the table's columns are not in the list endpoint at all («Варианты», «Обновлён»), so each row
 * reads the one-product endpoint for them (`useProductRowDetail`): the number and the date are the
 * backend's or they are an em dash. Nothing here computes a status the catalogue did not send.
 *
 * `wide`: eight columns are read across the screen, not in the measure of a paragraph — the same
 * decision the warehouse and orders panels made.
 */
export function ProductsPage() {
  const { filters, update } = useProductFilters()
  const table = useProductsTable(filters)
  const activate = useProductActivate(filters)
  const hide = useProductHide()

  /**
   * What the last successful operation did, in words (the stock panel's pattern: one transient
   * sentence pinned to the bottom edge). It speaks about the list rather than a row, which is right:
   * a new perfume usually lands on another page than the one being looked at, and a notice pinned to a
   * row that is not there points at nothing.
   */
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmHide, setConfirmHide] = useState<ProductRow | null>(null)
  /**
   * Activation asks the same question hiding does (owner request, 2026-12-04). Both buttons change what
   * the storefront sees, so both are answered before they are clicked — and «Активировать» can fail with
   * the documented `409` («no active variants»), which a button that fires the moment it is pressed
   * would report only after the fact.
   */
  const [confirmActivate, setConfirmActivate] = useState<ProductRow | null>(null)
  /**
   * Which record window is open, and the one sentence it may owe its visitor. `hint` is not decoration:
   * the requirements say the card of a freshly created product **opens with** «Товар скрыт. Пополните
   * остатки и активируйте», so the fact arrives where the manager is already looking rather than in a bar
   * behind a modal. It is `null` for a card opened from a row, which has nothing to announce.
   */
  const [card, setCard] = useState<{ id: string; hint: string | null } | null>(null)
  const [creating, setCreating] = useState(false)
  /** The product whose edit form is open (`PUT /api/products/{id}`), next to the card it was opened
   *  from — the card stays underneath, and when the save lands the cache it reads is already the answer,
   *  so the card is the new record by the time this form closes. */
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = useQuery({
    ...productDetailOptions(editingId ?? ''),
    enabled: editingId !== null,
  })

  // `variables` is the id that was passed to `mutate`, so the row that asked is the row that waits —
  // and only one of the two mutations is ever in flight, because a row offers one of them.
  const busyId = activate.isPending ? activate.variables : hide.isPending ? hide.variables : null
  // A failed action is shown on the row it happened to. The sentence is the server's, chosen by the
  // operation in `lib/errors.ts`; it stays until the manager retries or acts on another row.
  const actionError = activate.isError ? activate.error : hide.isError ? hide.error : null
  const actionErrorId = activate.isError ? activate.variables : hide.isError ? hide.variables : null

  const showError = table.error ? toAppError(table.error) : null
  const { view } = table
  const isEmpty = !table.isPending && !showError && view.rows.length === 0
  return (
    // See `AppLayout` and the orders panel: a page that grows is what lets the pager of a short
    // table sit above the footer instead of under the last row.
    <Page wide className="flex grow flex-col">
      {/* «Добавить товар» is not on this line: a header of controls 44 px tall pushed the rule
          under the button instead of under the title, so it lives in the toolbar now, at the level of
          «Строк на странице». The title itself shares its line with the other two panels and the way
          to the account (see `PanelHeader`). */}
      <PanelHeader title={copy.title} />

      <Toolbar
        size={filters.size}
        isFetching={table.isFetching}
        onCreate={() => setCreating(true)}
        onSize={(size) => update({ size })}
        onRefresh={table.refetch}
      />

      {notice ? <NoticeBar text={notice} onDone={() => setNotice(null)} /> : null}

      {showError ? (
        <ErrorState
          topRule={false}
          message={showError.message}
          traceId={showError.traceId}
          onRetry={table.refetch}
        />
      ) : null}

      {table.isPending ? <TableSkeleton /> : null}

      {view.rows.length > 0 ? (
        <ProductsTable
          rows={view.rows}
          busyId={busyId ?? null}
          errorId={actionErrorId ?? null}
          actionErrorMessage={actionError ? toAppError(actionError).message : null}
          onOpenCard={(productId) => setCard({ id: productId, hint: null })}
          onActivate={(product) => setConfirmActivate(product)}
          onHide={setConfirmHide}
        />
      ) : null}

      {isEmpty ? (
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="text-muted">{copy.empty}</p>
          {/* The requirements ask the empty list for a call to action rather than a dead end. It is the
              same control as the one in the title row — one meaning, one label, two places to meet it. */}
          <Button type="button" onClick={() => setCreating(true)}>
            {copy.add}
          </Button>
        </div>
      ) : null}

      {/* The condition is written again rather than read from `hasPager` so TypeScript keeps the
          `number` it needs: `totalPages` is `null` until the gateway says how many pages there are. */}
      {view.totalPages !== null && view.totalPages > 1 ? (
        <div className="mt-auto pt-8">
          <AdminPager
            page={filters.page}
            totalPages={view.totalPages}
            isFetching={table.isFetching}
            onChange={(page) => update({ page })}
          />
        </div>
      ) : null}

      {confirmActivate ? (
        <ConfirmDialog
          onClose={() => setConfirmActivate(null)}
          title={copy.actions.activate}
          hint={copy.questions.activate}
          confirmLabel={copy.actions.activate}
          busy={activate.isPending}
          onConfirm={() =>
            activate.mutate(confirmActivate.id, {
              onSuccess: () => {
                setConfirmActivate(null)
                setNotice(copy.notice.activated)
              },
            })
          }
        />
      ) : null}

      {confirmHide ? (
        <ConfirmDialog
          onClose={() => setConfirmHide(null)}
          title={copy.actions.hide}
          // The document's own sentence about what a `DELETE` is here: nothing is destroyed, and
          // activation is the way back. Said before the click, because «Скрыть» promises less than it
          // does until it says this.
          hint={copy.questions.hide}
          confirmLabel={copy.actions.hide}
          busy={hide.isPending}
          onConfirm={() =>
            hide.mutate(confirmHide.id, {
              onSuccess: () => {
                setConfirmHide(null)
                setNotice(copy.notice.hidden)
              },
            })
          }
        />
      ) : null}

      {card ? (
        <ProductCardDialog
          productId={card.id}
          hint={card.hint}
          onEdit={setEditingId}
          onClose={() => setCard(null)}
        />
      ) : null}

      {/* The record is asked for by the same cached read the card uses, so opening this form is not a
          second request — and the form mounts only once the fields are known, because a form of empty
          inputs over a product that exists would be a way to delete a description by looking at it. */}
      {editingId && editing.data ? (
        <ProductFormDialog
          product={editing.data}
          onClose={() => setEditingId(null)}
          onSaved={(saved) => {
            setEditingId(null)
            // The card underneath is already showing the saved record; the sentence is what tells the
            // manager that what they see is the answer and not what they left.
            if (saved.id) setCard({ id: saved.id, hint: copy.notice.updated })
            else setNotice(copy.notice.updated)
          }}
        />
      ) : null}

      {creating ? (
        <ProductFormDialog
          onClose={() => setCreating(false)}
          onSaved={(product) => {
            setCreating(false)
            // The `201` body is the only thing that decides which sentence is said — the contract never
            // states what `active` is on creation, so the panel does not either.
            const announcement = createdNotice(product)

            // A product without an id cannot be opened, and a panel that announced a creation it cannot
            // show is worse than one that shows the list it has; the sentence still lands in the bar.
            if (product.id) {
              setCard({ id: product.id, hint: announcement })
            } else {
              setNotice(announcement)
            }
          }}
        />
      ) : null}
    </Page>
  )
}

/**
 * What a `201` means on screen.
 *
 * The requirements promise a new product arrives hidden, and `notice.createdHidden` says so and what to
 * do next. But the contract never states what `active` is on creation, so the response decides which of
 * the two sentences is printed — a UI that asserted «скрыт» after a response saying `active: true` would
 * be a UI contradicting the backend.
 */
function createdNotice(product: ProductDto): string {
  return product.active === false ? copy.notice.createdHidden : copy.notice.created
}

/**
 * The controls above the table. There is no filter here by decision: the panel's contract gives the
 * gateway nothing to filter this list by (requirements, "Products Panel": no «active / hidden» filter),
 * so the toolbar carries the page size and the one control that is always honest.
 */
/**
 * The controls above the table: the way into creation, the number of rows, «Обновить». There is no
 * filter here by decision: the panel's contract gives the gateway nothing to filter this list by
 * (requirements, "Products Panel": no «active / hidden» filter).
 *
 * `items-end` and the right-hand group are the warehouse toolbar's own arithmetic (owner request,
 * 2026-12-04): every control here is a labelled box of one height, so the bottoms are the line they
 * share, and the two tools that work on the *list* — the page size and the reload — sit together on
 * the right where the warehouse panel keeps them. Creation is the odd one out: it is not a tool over
 * the list but a way out of it, so it stays at the head of the row.
 */
function Toolbar({
  size,
  isFetching,
  onCreate,
  onSize,
  onRefresh,
}: {
  size: number
  isFetching: boolean
  onCreate: () => void
  onSize: (size: number) => void
  onRefresh: () => void
}) {
  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-3">
      {/* Requirements, "Navigation": a product manager reaches creation from this panel, not by
          guessing a URL. The route and the endpoint are the guard, not the button — hiding it from
          somebody with the role would only be a secret. */}
      <Button type="button" onClick={onCreate}>
        {copy.add}
      </Button>

      <div className="ml-auto flex flex-wrap items-end gap-x-4 gap-y-3">
        <Select
          label={strings.admin.table.size}
          value={String(size)}
          onChange={(event) => onSize(Number(event.target.value))}
          className="w-auto"
        >
          {PAGE_SIZES.map((value) => (
            <option key={value} value={String(value)}>
              {value}
            </option>
          ))}
        </Select>

        {/* Deliberately level with the table and not above it: its number is true the moment it is
            clicked, while the page is a summary of a service that changes on its own. */}
        <Button variant="secondary" className="px-4" onClick={onRefresh} disabled={isFetching}>
          <RefreshCw size={15} className="mr-2" aria-hidden="true" />
          {strings.admin.refresh}
        </Button>
      </div>
    </div>
  )
}

/**
 * The eight columns, in the order the requirements name them, each with the measure its `<col>`
 * carries. One list drives the `<colgroup>` and the `<thead>` so a header cannot be written without a
 * measure and a measure cannot be written without a header — the pair the orders panel learned to keep
 * together for the same reason.
 *
 * The measures are the panel's own arithmetic: `productsTableClass` gives the table `min-w-[1208px]`, and
 * the `width` values below add up to exactly that (`ProductsPage.test.tsx` says so in a test, because a
 * column widened on its own quietly reintroduces the sideways scroll these numbers exist to prevent).
 */
const columns = [
  /** A photograph of a perfume needs no caption of its own, but the column has a name and a screen
      reader reaches it with the row's cells. */
  { label: copy.columns.image, width: 'w-[64px]', srOnly: true },
  { label: copy.columns.name, width: 'w-[248px]' },
  { label: copy.columns.brand, width: 'w-[144px]' },
  { label: copy.columns.gender, width: 'w-[112px]' },
  { label: copy.columns.status, width: 'w-[128px]' },
  /** The count and its word are read as one thing, so the header sits where the digits sit.
   *  Right-aligned no longer (owner request, 2026-12-04): the cell holds a sentence, «3 из 5
   *  активных», and a sentence hanging off the right edge of its column is prose asked to behave
   *  like a number. The money of the orders panel keeps its alignment for the opposite reason. */
  { label: copy.columns.variants, width: 'w-[136px]' },
  { label: copy.columns.updated, width: 'w-[152px]' },
  { label: copy.columns.actions, width: 'w-[224px]' },
] as const

/**
 * The table. Column widths are the panel's own arithmetic (`productsTableClass`): the eight `<col>`s
 * below add up to its `min-w`, and `ProductsPage.test.tsx` asserts that they still do — a column
 * widened on its own reintroduces the sideways scroll these measures exist to prevent.
 */
function ProductsTable({
  rows,
  busyId,
  errorId,
  actionErrorMessage,
  onOpenCard,
  onActivate,
  onHide,
}: {
  rows: ProductRow[]
  busyId: string | null
  errorId: string | null
  actionErrorMessage: string | null
  onOpenCard: (productId: string) => void
  onActivate: (product: ProductRow) => void
  onHide: (product: ProductRow) => void
}) {
  return (
    <div
      className={`${tableScrollClass} mt-6`}
      role="region"
      aria-label={copy.title}
      // A region that scrolls sideways has to be reachable by keyboard: the columns on the right of a
      // 375 px screen are otherwise only ever mouse territory.
      tabIndex={0}
    >
      {/* Never a rule under the final row: where the pager follows it draws its own `border-t`, and
          where it does not, a line under the last row reads as a row cut off (owner request,
          2026-12-04, as in the two other panels). */}
      <table className={`${productsTableClass} ${noLastRowRuleClass}`}>
        <colgroup>
          {columns.map((column) => (
            // The label is the key: two columns could share a measure, and a measure is not a name.
            <col key={column.label} className={column.width} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={thClass}>
                {'srOnly' in column && column.srOnly ? (
                  <span className="sr-only">{column.label}</span>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((product) => (
            <ProductRowView
              key={product.id}
              product={product}
              isBusy={busyId === product.id}
              actionError={errorId === product.id ? actionErrorMessage : null}
              onOpenCard={onOpenCard}
              onActivate={onActivate}
              onHide={onHide}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * One product, and the reason a row is a component rather than a `<tr>` in a map: it owns a query.
 * Fetched from the table, the details of every row would be re-asked on every page change; asked by
 * the row, they arrive per row, stay per row, and are shared with the card the same row opens.
 */
function ProductRowView({
  product,
  isBusy,
  actionError,
  onOpenCard,
  onActivate,
  onHide,
}: {
  product: ProductRow
  isBusy: boolean
  actionError: string | null
  onOpenCard: (productId: string) => void
  onActivate: (product: ProductRow) => void
  onHide: (product: ProductRow) => void
}) {
  const detail = useProductRowDetail(product.id)
  const variants = variantCell(detail, product.volumes)

  return (
    <>
      <tr
        className={
          // A hidden perfume stays in the manager's list, which means the list has to say which rows
          // are not on the storefront — and a row whose operation is in flight is the one exception
          // where the muting means «wait», not «hidden».
          isBusy ? rowBusyClass : product.active === false ? rowHiddenClass : undefined
        }
      >
        <td className={tdClass}>
          {/* 40 px: enough to recognise the bottle by shape and colour, not enough to make the row
              taller than the name beside it. The frame is the storefront's, so a missing photograph
              says the same thing here as it does in the catalogue. */}
          <ProductImage src={product.mainImage} alt="" ratio="square" className="w-10" />
        </td>
        <td className={tdNameClass}>
          {/* The name takes the manager to the perfume itself (owner request, 2026-12-04: the name
              and «Карточка» were two names for one button, and the wrong one was the bigger target).
              So the name is a link to the product page — the same destination the warehouse row's name
              already has — and the card is opened by the one control called «Карточка». */}
          {product.name ? (
            <Link
              to={`/products/${encodeURIComponent(product.id)}`}
              className="line-clamp-2 transition-colors hover:text-accent hover:underline motion-reduce:transition-none"
            >
              {product.name}
            </Link>
          ) : (
            strings.admin.table.notSpecified
          )}
        </td>
        <td className={tdClass}>{product.brand || strings.admin.table.notSpecified}</td>
        <td className={tdClass}>
          {/* A value outside the enum is printed as sent, never dropped: it is the backend's sentence
              about this perfume, and an empty cell would look like an absent one. */}
          {product.gender
            ? (strings.genders[product.gender as keyof typeof strings.genders] ?? product.gender)
            : strings.admin.table.notSpecified}
        </td>
        <td className={tdClass}>{copy.status[product.active === null ? 'unknown' : product.active ? 'active' : 'hidden']}</td>
        <td className={tdNumberClass}>
          <span className="block">{variants.counts}</span>
          {variants.volumes ? (
            // The volumes the list itself sent, under the count. A second line rather than a second
            // column: the requirements put both facts in this one cell.
            <span className="block text-xs text-muted">{variants.volumes}</span>
          ) : null}
        </td>
        <td className={tdNumberClass}>
          {detail?.updatedAt ? formatDateTime(detail.updatedAt) : strings.admin.table.notSpecified}
        </td>
        <td className={tdActionsClass}>
          {/* The warehouse panel's buttons (owner request, 2026-12-04): every row action of every panel
              is the same bordered box of the same height, so the eye finds them in the same place and
              with the same weight on all three pages. `!` on `min-h-9` because of the rule
              `button-styles.ts` warns about — Tailwind writes `min-h-9` *before* `min-h-11`, so the
              variant's 44 px would win and the compaction would be invisible. */}
          <div className="flex gap-2 whitespace-nowrap">
            <Button
              variant="secondary"
              className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
              onClick={() => onOpenCard(product.id)}
            >
              {/* The card of a perfume is the record the row only summarises. */}
              {copy.actions.card}
            </Button>
            {product.active === false ? (
              <Button
                variant="secondary"
                className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
                onClick={() => onActivate(product)}
                disabled={isBusy}
              >
                {copy.actions.activate}
              </Button>
            ) : null}
            {product.active === true ? (
              <Button
                variant="secondary"
                className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
                onClick={() => onHide(product)}
                disabled={isBusy}
              >
                {copy.actions.hide}
              </Button>
            ) : null}
            {/* `active === null` — a row that did not say — gets no operation. Choosing between «Скрыть»
                and «Активировать» by guessing would be this panel inventing a product state, and the
                card one row away already answers the question. */}
          </div>
        </td>
      </tr>

      {/* A failed action is a row of the table, not a strip floating over it: the sentence has to say
          which product it is about, and `role="alert"` because a failed «Активировать» must be said out
          loud — the button that was just pressed may now read the other way. */}
      {actionError ? (
        <tr>
          <td colSpan={8} className={tdClass}>
            <p role="alert" className="text-sm text-danger">
              {actionError}
            </p>
          </td>
        </tr>
      ) : null}
    </>
  )
}

/**
 * The «Варианты» cell: active out of total when every variant said whether it is active, the total
 * alone when some did not, the em dash while the row has not been read. Both numbers come from the same
 * response and neither is computed from the other (`toRowDetail`).
 *
 * The second line is the **volumes**, and it comes from the list rather than from the row's product —
 * `CatalogItemResponse.volumes` carries them, in the backend's own order, so a third request is not
 * needed to print them. The requirements ask for both facts in this one cell: how many volumes are live,
 * and what they are.
 */
function variantCell(detail: ProductRowDetail | null, volumes: number[]): { counts: string; volumes: string | null } {
  const counts =
    detail === null
      ? strings.admin.table.notSpecified
      : detail.activeVariants !== null && detail.totalVariants !== null
        ? copy.variants.activeOf
            .replace('{active}', String(detail.activeVariants))
            .replace('{total}', String(detail.totalVariants))
        : detail.totalVariants !== null
          ? copy.variants.total.replace('{total}', String(detail.totalVariants))
          : strings.admin.table.notSpecified

  return {
    counts,
    volumes: volumes.length === 0 ? null : copy.variants.volumes.replace('{volumes}', volumes.join(' / ')),
  }
}

function TableSkeleton() {
  return (
    <div className="mt-6 space-y-3" aria-hidden="true">
      <Skeleton className="h-px w-full" />
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex items-center gap-4">
          <Skeleton className="h-10 w-10 shrink-0" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-40" />
        </div>
      ))}
      <Skeleton className="h-px w-full" />
    </div>
  )
}
