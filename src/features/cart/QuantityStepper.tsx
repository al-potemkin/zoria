import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { MAX_QUANTITY, MIN_QUANTITY } from '@/features/cart/cart-store'
import { strings } from '@/lib/strings'

type QuantityStepperProps = {
  value: number
  onChange: (quantity: number) => void
}

const stepButtonClass =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-ink transition-colors hover:bg-cream disabled:cursor-not-allowed disabled:opacity-45'

/**
 * − N +, plus a typed value. The store clamps to an integer 1–1000, so the control can be
 * as literal as the user: typing `0` or `5000` commits and the field snaps back on blur.
 *
 * The draft only exists while the user is mid-edit; otherwise the value comes straight from
 * the store, so an external change (a merge from the product page, a clamp) appears without
 * an effect that syncs props into state.
 */
export function QuantityStepper({ value, onChange }: QuantityStepperProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const hintId = useId()
  const shown = draft ?? String(value)

  function commit(raw: string): void {
    const parsed = Number(raw)
    if (raw.trim() !== '' && Number.isFinite(parsed)) onChange(parsed)
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="inline-flex border border-sand">
        <button
          type="button"
          className={stepButtonClass}
          aria-label={strings.cart.decrease}
          disabled={value <= MIN_QUANTITY}
          onClick={() => onChange(value - 1)}
        >
          <Minus size={15} aria-hidden="true" />
        </button>

        <input
          type="number"
          className="h-11 w-14 border-x border-sand bg-transparent text-center text-sm text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          value={shown}
          min={MIN_QUANTITY}
          max={MAX_QUANTITY}
          inputMode="numeric"
          aria-label={strings.cart.quantity}
          aria-describedby={hintId}
          onChange={(event) => {
            setDraft(event.target.value)
            commit(event.target.value)
          }}
          onBlur={() => setDraft(null)}
        />

        <button
          type="button"
          className={stepButtonClass}
          aria-label={strings.cart.increase}
          disabled={value >= MAX_QUANTITY}
          onClick={() => onChange(value + 1)}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>

      <span id={hintId} className="text-[11px] text-muted">
        {strings.cart.quantityHint}
      </span>
    </div>
  )
}
