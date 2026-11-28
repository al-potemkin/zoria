import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'

type PriceProps = {
  /** A price from the backend. `null`/`undefined` is «не указано», never a made-up zero. */
  value: number | null | undefined
  /**
   * A word in front of the amount, kept in the same text node: «от» before the lowest price
   * the backend reports when a perfume has several volumes and prices.
   */
  prefix?: string
  /** Size and colour. The money voice itself is fixed here so prices cannot drift apart. */
  className?: string
}

/**
 * Every price the customer reads goes through this component and through `lib/format.ts` —
 * one voice for money, in the same way one function formats it.
 *
 * The voice is the interface sans, medium weight, with `tabular-nums`: a price is a number
 * to compare, not a word to be read in the display serif, and figures of equal width keep
 * the money in a list of cart lines in one column.
 */
export function Price({ value, prefix, className = '' }: PriceProps) {
  const missing = value === null || value === undefined || !Number.isFinite(value)

  return (
    <span className={`font-sans font-medium tabular-nums ${className}`}>
      {missing
        ? strings.common.notSpecified
        : `${prefix ? `${prefix} ` : ''}${formatPrice(value)}`}
    </span>
  )
}
