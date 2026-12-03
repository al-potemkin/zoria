import { useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { adminErrorMessage } from '@/features/admin/errors'
import { useStockAction } from '@/features/admin/stock/queries'
import type { StockFilters } from '@/features/admin/stock/filters'
import type { StockRow } from '@/features/admin/stock/mappers'
import {
  lowersOnHand,
  validateStockValue,
  type StockAction,
} from '@/features/admin/stock/validators'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

type StockDialogProps = {
  action: StockAction
  row: StockRow
  /** The key of the list whose row is being replaced after a successful write. */
  filters: StockFilters
  onClose: () => void
  /** Only after the cache already holds the new numbers — a notice that lies is worse than none. */
  onSaved: () => void
}

const copy = {
  receive: strings.admin.stock.receive,
  setOnHand: strings.admin.stock.setOnHand,
}

/**
 * One numeric dialog for both warehouse actions (requirements allow "inline in the row or in a
 * small dialog"; a table that scrolls sideways at 375 px is not where a typed number belongs).
 *
 * `Enter` confirms, `Esc` cancels, both through the shared dialog primitive. The value lives
 * only in this component: a failed attempt keeps it, so the manager corrects a number instead of
 * typing it again, and a `409` explains itself above the same field.
 *
 * A stocktake that *lowers* the quantity is confirmed here rather than in a second dialog: the
 * warning quotes the current value and the new one, which a generic "are you sure?" cannot do,
 * and one more layer over one number would only slow the honest case down.
 */
export function StockDialog({ action, row, filters, onClose, onSaved }: StockDialogProps) {
  const mutation = useStockAction(filters)
  const [value, setValue] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [confirmedReduction, setConfirmedReduction] = useState(false)

  const showError = mutation.error ? toAppError(mutation.error) : null
  const isSetOnHand = action === 'setOnHand'
  const entered = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null
  const lowering = isSetOnHand && entered !== null && lowersOnHand(row.onHand, entered)

  // The message under the field: a client-side complaint first, then the `400 errors[]` entry
  // the gateway sent for this very field (`quantity` / `onHand`, the names in the request body).
  const serverFieldError =
    showError?.status === 400 ? (showError.fieldErrors[action === 'receive' ? 'quantity' : 'onHand'] ?? null) : null
  const shownFieldError = fieldError ?? serverFieldError

  async function submit(): Promise<void> {
    const problem = validateStockValue(action, value)
    if (problem !== null) {
      setFieldError(problem)
      return
    }

    if (lowering && !confirmedReduction) {
      setConfirmedReduction(true)
      return
    }

    try {
      await mutation.mutateAsync({ action, sku: row.sku, value: Number(value.trim()) })
      onSaved()
    } catch {
      // `mutation.error` is what the dialog renders; a failed write must not look like a closed one.
    }
  }

  return (
    <ConfirmDialog
      form
      title={copy[action].title}
      hint={copy[action].hint}
      confirmLabel={isSetOnHand && lowering && confirmedReduction ? copy.setOnHand.reduceConfirm : copy[action].confirm}
      busy={mutation.isPending}
      error={showError ? adminErrorMessage(showError) : null}
      onClose={onClose}
      onConfirm={() => void submit()}
    >
      <div className="mt-4 flex flex-col gap-4">
        {/* Which position this is, and the two numbers the decision is made on: `onHand` is what
            is being replaced, `reserved` is what the backend will not let the new value fall below. */}
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{strings.admin.stock.columns.sku}</dt>
            <dd className="mt-1">{row.sku}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{strings.admin.stock.position.onHand}</dt>
            <dd className="mt-1 tabular-nums">{row.onHand ?? strings.admin.table.notSpecified}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{strings.admin.stock.position.reserved}</dt>
            <dd className="mt-1 tabular-nums">{row.reserved ?? strings.admin.table.notSpecified}</dd>
          </div>
        </dl>

        <Input
          label={copy[action].field}
          // A number field the manager can fill from a keypad without the keyboard lying about it.
          inputMode="numeric"
          autoComplete="off"
          name={isSetOnHand ? 'onHand' : 'quantity'}
          value={value}
          error={shownFieldError ?? undefined}
          hint={copy[action].limit}
          onChange={(event) => {
            setValue(event.target.value)
            // A new value is a new attempt: both complaints about the previous one stop applying.
            setFieldError(null)
            setConfirmedReduction(false)
          }}
        />

        {/* The warning owns a line that is there before it has anything to say — the rule `Input`
            states for a field, applied to a dialog. It appears the moment a typed number comes in
            below the current remainder, and a sentence arriving from nothing pushed the two buttons
            down and with them the whole panel, since the panel is centred (owner request). The
            height is the one Chromium gives a single `text-sm` line. Only «Сверка остатка» can say
            this, so only that dialog pays for the line; «Пополнение» gets none. */}
        {isSetOnHand ? (
          <p role="status" className="min-h-[1.3125rem] text-sm text-danger">
            {lowering
              ? copy.setOnHand.reduceHint
                  .replace('{from}', String(row.onHand))
                  .replace('{to}', String(entered))
              : ''}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  )
}
