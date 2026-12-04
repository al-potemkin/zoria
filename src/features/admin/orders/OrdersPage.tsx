import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { PanelHeader } from '@/features/admin/PanelHeader'
import { AdminPager } from '@/features/admin/AdminPager'
import {
  noLastRowRuleClass,
  ordersTableClass,
  rowBusyClass,
  tableScrollClass,
  tdActionsClass,
  tdClass,
  tdCodeClass,
  tdNumberClass,
  thClass,
} from '@/features/admin/table-styles'
import { OrderCardDialog } from '@/features/admin/orders/OrderCardDialog'
import { PAGE_SIZES } from '@/features/admin/orders/filters'
import { useOrdersTable } from '@/features/admin/orders/queries'
import { useOrderFilters } from '@/features/admin/orders/useOrderFilters'
import type { OrderRow } from '@/features/admin/orders/mappers'
import { orderStatusValues, orderStatusLabel, managerActions, type ManagerOrderAction } from '@/features/orders/order-status'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Page } from '@/components/layout/Page'
import { toAppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'

const copy = strings.admin.orders

/**
 * The orders panel (F10c): every customer's order, and the two things a manager may do to one.
 *
 * What the panel is: a queue. It shows the state the order service reports and offers the three
 * transitions of that service — ship a paid order, confirm a return, reject a return. What it is
 * not: an editor. The contents, the prices and the address of an order are not editable here or
 * anywhere, and the panel does not pretend otherwise: there is no «Изменить», no field, no form.
 *
 * The status filter is kept in the URL, so a link to `?status=RETURN_REQUESTED` opens the queue of
 * return requests in a second tab and the back button walks the manager out of a filter they walked
 * into.
 *
 * `wide`: six columns of money and dates are read across the screen, not in the measure of a
 * paragraph — the same measure the warehouse panel uses.
 */
export function OrdersPage() {
  const { filters, update, setFilter } = useOrderFilters()
  const table = useOrdersTable(filters)
  const [card, setCard] = useState<{ id: string; action: ManagerOrderAction | null } | null>(null)

  const showError = table.error ? toAppError(table.error) : null
  const { view } = table
  const isEmpty = !table.isPending && !showError && view.rows.length === 0

  return (
    // `flex grow flex-col` is what puts the pager above the footer when the table does not fill the
    // screen (owner request, 2026-12-04; measured in `AppLayout`).
    <Page wide className="flex grow flex-col">
      {/* The title, and to its right the other two panels and the way to the account (owner request,
          2026-12-04: «на одном уровне с «Товары» с выравниванием по правой стороне»). */}
      <PanelHeader title={copy.title} />

      <Toolbar
        size={filters.size}
        status={filters.status}
        isFetching={table.isFetching}
        onSize={(size) => update({ size })}
        onStatus={setFilter}
        onRefresh={table.refetch}
      />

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
        <OrdersTable
          rows={view.rows}
          // The order whose card is open is muted: it says which order the dialog on screen belongs
          // to, and its buttons are one request too many while the card is deciding.
          busyId={card?.id ?? null}
          onOpen={(id) => setCard({ id, action: null })}
          onAction={(action, id) => setCard({ id, action })}
        />
      ) : null}

      {isEmpty ? <p className="mt-8 text-muted">{strings.admin.table.empty}</p> : null}

      {/* `mt-auto` puts the pager at the bottom of the screen while the page is not full and does
          nothing when it is: an auto margin has no free space to take. `pt-8` is the gap the pager
          used to carry itself. */}
      {view.rows.length > 0 && view.totalPages !== null && view.totalPages > 1 ? (
        <div className="mt-auto pt-8">
          <AdminPager
            page={filters.page}
            totalPages={view.totalPages}
            isFetching={table.isFetching}
            onChange={(page) => update({ page })}
          />
        </div>
      ) : null}

      {card ? (
        <OrderCardDialog
          id={card.id}
          filters={filters}
          initialAction={card.action}
          // What changed is said inside the card, next to the status it became, and stays said until
          // the card is closed. The list under it needs no second notice: the row is already showing
          // the new status, and a sentence about a change the manager can see is noise.
          onClose={() => setCard(null)}
        />
      ) : null}
    </Page>
  )
}

/**
 * The tools above the table: the status the list is filtered by, then — on the right, where the two
 * tools that work on the *list* sit in every panel — the number of rows and «Обновить».
 *
 * There is deliberately no «Возврат запрошен» button (owner request, 2026-12-04): it was a second
 * control over the state the dropdown already holds, and a queue of eight statuses that can also be
 * reached by one click is a button whose only job was to disagree with the dropdown about which one is
 * showing. The queue is a status, and it is chosen where every status is chosen.
 *
 * `items-end` aligns the boxes by their bottoms — the same rule the warehouse toolbar learned: every
 * control here is a labelled box of one height, so the bottoms are the line they share.
 */
function Toolbar({
  size,
  status,
  isFetching,
  onSize,
  onStatus,
  onRefresh,
}: {
  size: number
  status: string | undefined
  isFetching: boolean
  onSize: (size: number) => void
  onStatus: (status: (typeof orderStatusValues)[number] | undefined) => void
  onRefresh: () => void
}) {
  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-3">
      <Select
        label={copy.filter.status}
        // «Все» is not a status: it is the absence of the parameter, so it is the empty value and
        // the URL stays clean.
        value={status ?? ''}
        onChange={(event) => {
          const next = event.target.value
          onStatus(next === '' ? undefined : (next as (typeof orderStatusValues)[number]))
        }}
        className="w-auto"
      >
        <option value="">{copy.filter.all}</option>
        {orderStatusValues.map((value) => (
          <option key={value} value={value}>
            {orderStatusLabel(value)}
          </option>
        ))}
      </Select>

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

        <Button variant="secondary" className="px-4" onClick={onRefresh} disabled={isFetching}>
          <RefreshCw size={15} className="mr-2" aria-hidden="true" />
          {strings.admin.refresh}
        </Button>
      </div>
    </div>
  )
}

/**
 * The list while it loads: the rhythm of the rows the page will hold, so nothing jumps when the
 * first page arrives.
 */
function TableSkeleton() {
  return (
    <>
      <p role="status" className="mt-6 text-sm text-muted">
        {strings.common.loading}
      </p>
      <div className="mt-4 flex flex-col" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-sand py-4">
            <Skeleton className="h-4 w-24 shrink-0" />
            <Skeleton className="h-4 w-28 shrink-0" />
            <Skeleton className="h-4 w-32 shrink-0" />
            <Skeleton className="h-4 w-20 shrink-0" />
            <Skeleton className="h-4 w-28 shrink-0" />
            <Skeleton className="h-9 w-40 shrink-0" />
          </div>
        ))}
      </div>
    </>
  )
}

/**
 * The six columns of this table: the header, the measure and the alignment, in one place. The
 * measures are written down and not left to the content (see `tableFixedClass`) because a status
 * label of «Возврат запрошен» and a «Статус: UNKNOWN_THING» sentence must not move the money out of
 * its column — the same rule the owner asked for in the warehouse panel.
 *
 * The total is 1208 px: the sum of the six measures below. It is chosen, not squeezed — the panel is
 * full width with 32 px of padding on each side, so 1216 px are what a 1280 px laptop gives, and a
 * table wider than that is a sideways scrollbar on the machine the owner works on. The last column is
 * the one that cannot be guessed: the requirements want the action buttons in the list as well as in
 * the card, and a `RETURN_REQUESTED` row carries three of them on one line — «Подробнее» 120 px,
 * «Подтвердить возврат» 192 px, «Отклонить возврат» 174 px, measured in a browser, plus the gaps and
 * the cell padding. Change a measure, change `min-w-[1208px]` in `ordersTableClass`; the test adds
 * them up.
 *
 * There is no recipient/city column: `admin-panel-requirements.md` asks for one "if the list response
 * contains `delivery`", and the list's element in `order-service.json` (`OrderSummaryResponse`) has
 * no `delivery` field, so there is nothing to print. The card shows it in full.
 */
const columns = [
  { label: copy.columns.id, width: 'w-[120px]' },
  { label: copy.columns.createdAt, width: 'w-[140px]' },
  { label: copy.columns.status, width: 'w-[150px]' },
  { label: copy.columns.total, width: 'w-[130px]', align: 'right' },
  /**
   * Not right-aligned (owner request, 2026-12-04): this cell holds a date and time, and a date is not
   * money — the reason the total to its left keeps its alignment is that a column of amounts is added
   * up by eye. A deadline is read as a sentence, so it sits where sentences sit.
   */
  { label: copy.columns.expiresAt, width: 'w-[140px]' },
  { label: copy.columns.actions, width: 'w-[528px]' },
] as const

const thAlign = (column: (typeof columns)[number]): string =>
  'align' in column && column.align === 'right' ? `${thClass} text-right` : thClass

function OrdersTable({
  rows,
  busyId,
  onOpen,
  onAction,
}: {
  rows: OrderRow[]
  busyId: string | null
  onOpen: (id: string) => void
  onAction: (action: ManagerOrderAction, id: string) => void
}) {
  return (
    <div
      className={`${tableScrollClass} mt-6`}
      role="region"
      aria-label={copy.title}
      tabIndex={0}
    >
      {/* The last order never closes with a rule: under it is either the pager, which draws its own,
          or the end of the page — and in both cases a line under the final row reads as a row that was
          cut off (owner request, 2026-12-04: «убери разделитель после последней позиции»). */}
      <table className={`${ordersTableClass} ${noLastRowRuleClass}`}>
        <colgroup>
          {columns.map((column) => (
            // The label is the key: the two money columns and the deadline are the same measure, and
            // a measure is not a name — React would see three identical keys and say so.
            <col key={column.label} className={column.width} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={thAlign(column)}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id !== '' ? row.id : `row-${index}`} className={row.id === busyId ? rowBusyClass : undefined}>
              {/* The row is announced by its number, the same way the stock table announces a row by
                  its SKU: «Подробнее» then reads as «Подробнее» of this order without repeating the
                  id in every button. */}
              <th scope="row" className={tdCodeClass}>
                {/* The list prints a short id (requirements, "Orders Panel"); the full one is in the
                    card, which is where a support conversation copies it from. */}
                {row.number || strings.admin.table.notSpecified}
              </th>
              <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                {formatDateTime(row.createdAt) || strings.admin.table.notSpecified}
              </td>
              {/* `break-all` because a status the frontend has never met arrives as one long
                  uppercase token (`UNKNOWN_STATUS_NAME`), and a token that cannot break would push
                  the money out of its column — the one thing fixed columns exist to prevent. Known
                  labels are short phrases and never reach the break. */}
              <td className={`${tdClass} break-all`}>
                {/* The label module the customer's order page uses too, so the same order is called
                    the same thing in both halves of this app. An unknown value keeps its own
                    spelling inside a neutral sentence. */}
                {orderStatusLabel(row.status)}
              </td>
              <td className={`${tdNumberClass} text-right`}>
                <Price value={row.totalAmount} />
              </td>
              <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                {/* Printed where a deadline still means something — an order waiting for payment
                    (requirements). Every other status had its deadline; `expiresAt` on a `PAID` row
                    would read as a promise to do something about it. */}
                {row.expiresAt ? formatDateTime(row.expiresAt) : strings.admin.table.notSpecified}
              </td>
              <td className={tdActionsClass}>
                <RowActions row={row} onOpen={onOpen} onAction={onAction} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The buttons of a row: always the way into the order, plus whatever this status allows a manager to
 * do. An empty cell for a `CANCELLED` order is not a missing feature — the table of the requirements
 * says "view only" for six of the eight statuses, and this is what that looks like.
 *
 * A button that decides something does not decide it here: it opens the card with that decision
 * already chosen, so the manager sees the contents of the order before agreeing (requirements,
 * "Return actions"), and the confirmation dialog the app uses everywhere else is the one that asks.
 */
function RowActions({
  row,
  onOpen,
  onAction,
}: {
  row: OrderRow
  onOpen: (id: string) => void
  onAction: (action: ManagerOrderAction, id: string) => void
}) {
  const actions = managerActions(row.status)

  return (
    // One line, whatever the screen (owner rule from the warehouse panel): an action that wraps
    // under another is an action the manager does not see while scrolling sideways. `min-h-9!` over
    // the variant's 44 px is that panel's compaction; `pointer-coarse:` gives the 44 px target back
    // to a finger. Both carry `!` because of the rule `button-styles.ts` warns about — Tailwind
    // writes `min-h-9` *before* `min-h-11`, so the variant would simply win.
    <div className="flex gap-2 whitespace-nowrap">
      {/* First and always in the same column of the row: the number of action buttons changes with
          the status, and a control that moves between rows is a control a fast click misses. */}
      <Button
        variant="secondary"
        className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
        onClick={() => onOpen(row.id)}
      >
        {copy.actions.details}
      </Button>
      {actions.map((action) => (
        <Button
          key={action}
          variant="secondary"
          className="min-h-9! px-3 text-sm pointer-coarse:min-h-11!"
          onClick={() => onAction(action, row.id)}
        >
          {copy.actions[action]}
        </Button>
      ))}
    </div>
  )
}
