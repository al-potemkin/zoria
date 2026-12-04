import { useState } from 'react'
import { Link } from 'react-router'
import { RefreshCw } from 'lucide-react'
import { PanelHeader } from '@/features/admin/PanelHeader'
import { AdminPager } from '@/features/admin/AdminPager'
import {
  noLastRowRuleClass,
  rowBusyClass,
  tableFixedClass,
  tableScrollClass,
  tdActionsClass,
  tdClass,
  tdCodeClass,
  tdNameClass,
  tdNumberClass,
  thClass,
} from '@/features/admin/table-styles'
import { StockDialog } from '@/features/admin/stock/StockDialog'
import { useProductName, useStockTable } from '@/features/admin/stock/queries'
import { useStockFilters } from '@/features/admin/stock/useStockFilters'
import { PAGE_SIZES } from '@/features/admin/stock/filters'
import type { StockAction } from '@/features/admin/stock/validators'
import type { StockRow } from '@/features/admin/stock/mappers'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input } from '@/components/ui/Input'
import { NoticeBar } from '@/components/ui/NoticeBar'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Page } from '@/components/layout/Page'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'

/**
 * The warehouse panel (F10b): every stock position, two actions on a row.
 *
 * What the panel is not: a place that decides anything. `available` is the backend's number, the
 * `inStock` flag of the catalogue is set by a Kafka event this request cannot see, and the row of
 * a brand-new variant arrives late — so the panel shows the numbers it was given and offers
 * «Обновить». It never writes a quantity of its own into a row. (The sentence that used to say all
 * of this above the table left with the owner's 2026-12-02 pass — the panel is the statement.)
 *
 * `wide`: six columns of numbers are read across the screen, not in the measure of a paragraph.
 */
export function StockPage() {
  const { filters, update, clearFilter, hasFilter } = useStockFilters()
  const table = useStockTable(filters)
  const [dialog, setDialog] = useState<{ action: StockAction; row: StockRow } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const showError = table.error ? toAppError(table.error) : null
  const view = table.data
  const isEmpty = !table.isPending && !showError && (view?.rows.length ?? 0) === 0

  return (
    // See `AppLayout` and the orders panel: a page that grows is what lets the pager of a short
    // table sit above the footer instead of under the last row.
    <Page wide className="flex grow flex-col">
      <PanelHeader title={strings.admin.stock.title} />

      {/* The key is the URL's filter value: the back button, «Сбросить фильтр» and a pasted link
          all change it without anyone touching the field, and the field must not go on showing
          what no longer applies. Remounting is React's own way of saying “start from this”. */}
      <Toolbar
        key={`filter-${filters.productId ?? ''}`}
        filters={filters}
        hasFilter={hasFilter}
        isFetching={table.isFetching}
        onSize={(size) => update({ size })}
        onFilter={(productId) => update({ productId })}
        onClear={clearFilter}
        onRefresh={() => void table.refetch()}
      />

      {showError ? (
        <ErrorState
          topRule={false}
          message={showError.message}
          traceId={showError.traceId}
          onRetry={() => void table.refetch()}
        />
      ) : null}

      {table.isPending ? <TableSkeleton rows={Math.min(filters.size, 8)} /> : null}
      {view && view.rows.length > 0 ? (
        <StockTable
          rows={view.rows}
          // The row whose dialog is open is muted: it says which position the numbers on screen
          // belong to, and the two buttons of that row are one request too many.
          busySku={dialog?.row.sku ?? null}
          // The pager opens with a `border-t` of its own: the last row must not add a second one.
          onAction={(action, row) => setDialog({ action, row })}
        />
      ) : null}

      {isEmpty ? (
        <div className="mt-8">
          <p className="text-muted">{strings.admin.table.empty}</p>
          <p className="mt-2 max-w-prose text-sm text-muted">{strings.admin.stock.emptyHint}</p>
        </div>
      ) : null}

      {view && view.rows.length > 0 && view.totalPages > 1 ? (
        <div className="mt-auto pt-8">
          <AdminPager
            page={filters.page}
            totalPages={view.totalPages}
            isFetching={table.isFetching}
            onChange={(page) => update({ page })}
          />
        </div>
      ) : null}

      {dialog ? (
        <StockDialog
          action={dialog.action}
          row={dialog.row}
          filters={filters}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            setNotice(strings.admin.stock.notice.saved)
          }}
        />
      ) : null}

      {notice ? <NoticeBar text={notice} onDone={() => setNotice(null)} /> : null}
    </Page>
  )
}

/**
 * The row of tools above the table. The `productId` field is applied on submit, not per
 * keystroke: the value is a UUID, so nobody types it fast, and every character would otherwise
 * ask the gateway for a page.
 *
 * `items-end` is the whole alignment (owner request): the field, «Показать», the page size and
 * «Обновить» are boxes of one height (`min-h-11`), so aligning their bottoms puts them on one
 * line with their labels above. That is only true because the field gives back the reserved
 * message line — nothing here can be invalid, and its hint lives inside the box as a placeholder.
 */
function Toolbar({
  filters,
  hasFilter,
  isFetching,
  onSize,
  onFilter,
  onClear,
  onRefresh,
}: {
  filters: { productId?: string; size: number }
  hasFilter: boolean
  isFetching: boolean
  onSize: (size: number) => void
  onFilter: (productId: string | undefined) => void
  onClear: () => void
  onRefresh: () => void
}) {
  const [draft, setDraft] = useState(filters.productId ?? '')

  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-3">
      <form
        className="flex min-w-0 flex-1 flex-wrap items-end gap-x-3 gap-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          onFilter(draft.trim() === '' ? undefined : draft.trim())
        }}
      >
        <Input
          label={strings.admin.stock.filter.productId}
          placeholder={strings.admin.stock.filter.productIdHint}
          reserveMessageLine={false}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-56 flex-1"
          autoComplete="off"
          name="productId"
        />
        <Button type="submit" variant="secondary" className="px-4">
          {strings.admin.stock.filter.apply}
        </Button>

        {hasFilter ? (
          <Button type="button" variant="ghost" className="px-1" onClick={() => { setDraft(''); onClear() }}>
            {strings.admin.stock.filter.clear}
          </Button>
        ) : null}
      </form>

      <Select
        label={strings.admin.table.size}
        value={String(filters.size)}
        onChange={(event) => onSize(Number(event.target.value))}
        className="w-auto"
      >
        {PAGE_SIZES.map((size) => (
          <option key={size} value={String(size)}>
            {size}
          </option>
        ))}
      </Select>

      <Button variant="secondary" className="px-4" onClick={onRefresh} disabled={isFetching}>
        <RefreshCw size={15} className="mr-2" aria-hidden="true" />
        {strings.admin.refresh}
      </Button>
    </div>
  )
}

/**
 * The table while it loads: the same rhythm of lines the numbers will occupy, so the page does
 * not jump when the first page arrives. Eight lines is a screenful, not the page size — a
 * skeleton that is 100 rows tall is a wall, not a preview.
 */
function TableSkeleton({ rows }: { rows: number }) {
  return (
    <>
      <p role="status" className="mt-6 text-sm text-muted">{strings.common.loading}</p>
      <div className="mt-4 flex flex-col" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-sand py-4">
            <Skeleton className="h-4 w-32 shrink-0" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-16 shrink-0" />
            <Skeleton className="h-4 w-16 shrink-0" />
            <Skeleton className="h-4 w-16 shrink-0" />
            <Skeleton className="h-9 w-32 shrink-0" />
          </div>
        ))}
      </div>
    </>
  )
}

/**
 * One table, six columns, no client-side sorting (the API has none, and sorting one page while
 * the rest of the positions stay elsewhere would mislead — requirements, "Tables").
 *
 * The wrapper scrolls sideways on a narrow screen and is focusable, so the keyboard can move
 * inside it; the actions stay in the row, never behind a menu.
 */
/**
 * The seven columns of this table, in order, with the measure each is given — see
 * `tableFixedClass` for why the measures are written down rather than left to the content. They
 * are a reading of the real content, not round numbers: an article is the smallest type on the row
 * and may break, `productId` underneath the name is 36 characters and should not have to, and the
 * last column is the one that cannot be guessed — «Пополнить» and «Задать остаток» beside each
 * other on one line are 254 px, plus their gap and the padding of the cell.
 *
 * The product name is the only column that grows with whatever is spare, so a long name costs lines
 * and not positions. The seven measures add up to the `min-w-[1170px]` of `tableFixedClass` — change
 * one, change the other.
 */
const columns = [
  'w-[150px]', // article
  'w-[270px]', // product
  'w-[110px]', // on hand
  'w-[115px]', // reserved
  'w-[105px]', // available
  'w-[130px]', // updated
  'w-[290px]', // actions
]

function StockTable({
  rows,
  busySku,
  onAction,
}: {
  rows: StockRow[]
  busySku: string | null
  onAction: (action: StockAction, row: StockRow) => void
}) {
  return (
    <div
      className={`${tableScrollClass} mt-6`}
      role="region"
      aria-label={strings.admin.stock.title}
      tabIndex={0}
    >
      {/* Never a rule under the final row: the pager below draws one, and where there is no pager a
          line under the last row reads as a row cut off (owner request, 2026-12-04). */}
      <table className={`${tableFixedClass} ${noLastRowRuleClass}`}>
        {/* Under `table-fixed` the measures of the columns come from here and from nowhere else, so
            a long article or a long name can only cost a line inside its own column (owner request).
            Seven `<col>`s for seven `<th>`s; `columns` keeps the two in step. On a screen wider than
            the minimum the spare is shared out proportionally — at 1280 px the article is 156 px
            rather than the 150 declared, every column by the same ratio, and the alignment the whole
            exercise is about does not move an inch. */}
        <colgroup>
          {columns.map((column) => (
            <col key={column} className={column} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={thClass}>{strings.admin.stock.columns.sku}</th>
            <th scope="col" className={thClass}>{strings.admin.stock.columns.product}</th>
            <th scope="col" className={`${thClass} text-right`}>{strings.admin.stock.columns.onHand}</th>
            <th scope="col" className={`${thClass} text-right`}>{strings.admin.stock.columns.reserved}</th>
            <th scope="col" className={`${thClass} text-right`}>{strings.admin.stock.columns.available}</th>
            <th scope="col" className={thClass}>{strings.admin.stock.columns.updated}</th>
            <th scope="col" className={thClass}>{strings.admin.stock.columns.actions}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.sku !== '' ? row.sku : `row-${index}`} className={row.sku === busySku ? rowBusyClass : undefined}>
              <th scope="row" className={tdCodeClass}>{row.sku || strings.admin.table.notSpecified}</th>
              <td className={tdNameClass}>
                {/* The name arrives from a second read and may never come (a hidden product is not
                    readable without the PRODUCT_MANAGER role). `productId` is always shown, so the
                    row is complete either way (requirements, "Stock Panel"). */}
                <ProductCell productId={row.productId} />
              </td>
              <td className={`${tdNumberClass} text-right`}>{row.onHand ?? strings.admin.table.notSpecified}</td>
              <td className={`${tdNumberClass} text-right`}>{row.reserved ?? strings.admin.table.notSpecified}</td>
              <td className={`${tdNumberClass} text-right`}>
                <AvailableCell value={row.available} />
              </td>
              <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                {formatDateTime(row.updatedAt) || strings.admin.table.notSpecified}
              </td>
              <td className={tdActionsClass}>
                <RowActions row={row} onAction={onAction} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Name when the catalogue would tell us, `productId` underneath in any case. */
function ProductCell({ productId }: { productId: string }) {
  const name = useProductName(productId)

  if (productId === '') return <span className="text-muted">{strings.admin.table.notSpecified}</span>

  return (
    <div className="flex flex-col gap-0.5">
      {/* The name is the way to the perfume (owner request, 2026-12-02). A link and not the whole
          row: the row carries two buttons of its own, and a click that could be either a
          navigation or an action is a click nobody trusts. When the catalogue will not give a name
          (a hidden product, no PRODUCT_MANAGER role), the id underneath is the link instead, so
          the row is never a dead end. */}
      <Link
        to={`/products/${encodeURIComponent(productId)}`}
        // Two lines and no more (owner request, 2026-12-04). The column already cannot move its
        // neighbours — `table-fixed` settled that — but a name of six lines still made this row
        // three times the height of its neighbours and left the numbers and the buttons floating in
        // the middle of it. Clamped, every row stays within one line of its tallest control, and
        // `title` gives the whole name back to whoever needs to read it.
        title={name ?? undefined}
        className="line-clamp-2 transition-colors hover:text-accent hover:underline motion-reduce:transition-none"
      >
        {name ?? strings.admin.table.notSpecified}
      </Link>
      <span className="text-xs text-muted">{productId}</span>
    </div>
  )
}

/**
 * `available` is the backend's own number and is never recomputed here. Zero is said in words as
 * well as digits: a status that lives only in a colour is not a status a screen reader sees.
 */
/**
 * `0` is said in words, and said once (owner request, 2026-12-04): «Нет в наличии» under a `0` is
 * the same fact written twice, and the digit is the smaller of the two.
 */
function AvailableCell({ value }: { value: number | null }) {
  if (value === null) return <>{strings.admin.table.notSpecified}</>
  if (value !== 0) return <>{value}</>

  return <span className="block text-xs uppercase tracking-[0.12em]">{strings.admin.stock.outOfStock}</span>
}

function RowActions({
  row,
  onAction,
}: {
  row: StockRow
  onAction: (action: StockAction, row: StockRow) => void
}) {
  return (
    // One line, whatever the screen: an action that wraps under another is an action the manager
    // does not see while scrolling sideways (owner request). `min-h-9` over the variant's 44 px is
    // the compaction the same request asked for; `pointer-coarse:` gives the 44 px target back to a
    // finger, where a small target is not a preference but a missed press.
    //
    // Both carry `!` because of the rule `button-styles.ts` warns about: two utilities for one
    // property are resolved by generation order, and Tailwind writes `min-h-9` *before* `min-h-11`
    // — the variant's 44 px would simply win, and the compaction would be invisible.
    <div className="flex gap-2 whitespace-nowrap">
      <Button
        variant="secondary"
        className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
        onClick={() => onAction('receive', row)}
      >
        {strings.admin.stock.actions.receive}
      </Button>
      <Button
        variant="secondary"
        className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
        onClick={() => onAction('setOnHand', row)}
      >
        {strings.admin.stock.actions.setOnHand}
      </Button>
    </div>
  )
}
