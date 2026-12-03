import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { ManageTabs } from '@/features/admin/ManageTabs'
import { AdminPager } from '@/features/admin/AdminPager'
import {
  rowBusyClass,
  tableClass,
  tableScrollClass,
  tdClass,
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
 * a brand-new variant arrives late — so the panel shows the numbers it was given, says once that
 * they can lag, and offers «Обновить». It never writes a quantity of its own into a row.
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
    <Page>
      <ManageTabs />

      <h1 className="mt-6 border-b border-sand pb-2 text-3xl">{strings.admin.stock.title}</h1>
      <p className="mt-2 max-w-prose text-sm text-muted">{strings.admin.stock.hint}</p>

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
        <AdminPager
          page={filters.page}
          totalPages={view.totalPages}
          isFetching={table.isFetching}
          onChange={(page) => update({ page })}
        />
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
          hint={strings.admin.stock.filter.productIdHint}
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
      <table className={tableClass}>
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
              <th scope="row" className={`${tdClass} font-normal`}>{row.sku || strings.admin.table.notSpecified}</th>
              <td className={tdClass}>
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
              <td className={tdClass}>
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
      <span className={name ? undefined : 'text-muted'}>
        {name ?? strings.admin.table.notSpecified}
      </span>
      <span className="text-xs text-muted">{productId}</span>
    </div>
  )
}

/**
 * `available` is the backend's own number and is never recomputed here. Zero is said in words as
 * well as digits: a status that lives only in a colour is not a status a screen reader sees.
 */
function AvailableCell({ value }: { value: number | null }) {
  if (value === null) return <>{strings.admin.table.notSpecified}</>
  if (value !== 0) return <>{value}</>

  return (
    <>
      <span className="block">{value}</span>
      <span className="block text-xs uppercase tracking-[0.12em]">{strings.admin.stock.outOfStock}</span>
    </>
  )
}

function RowActions({
  row,
  onAction,
}: {
  row: StockRow
  onAction: (action: StockAction, row: StockRow) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        className="min-h-11 px-3 text-sm"
        onClick={() => onAction('receive', row)}
      >
        {strings.admin.stock.actions.receive}
      </Button>
      <Button
        variant="secondary"
        className="min-h-11 px-3 text-sm"
        onClick={() => onAction('setOnHand', row)}
      >
        {strings.admin.stock.actions.setOnHand}
      </Button>
    </div>
  )
}
