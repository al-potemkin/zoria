import { strings } from '@/lib/strings'

/**
 * The two ranges of `docs/backend/openapi/inventory-service.json` (`ReceiveStockRequest`
 * 1…1 000 000, `SetOnHandRequest` 0…10 000 000) and the client-side check of the one number
 * field the warehouse dialog has.
 *
 * The ranges are checked twice on purpose. Here they stop an obvious typo before a request;
 * the gateway checks them again and its `400 errors[]` is what actually decides (AGENTS.md §6).
 */
export type StockAction = 'receive' | 'setOnHand'

export const stockLimits: Record<StockAction, { min: number; max: number }> = {
  receive: { min: 1, max: 1_000_000 },
  setOnHand: { min: 0, max: 10_000_000 },
}

/** `null` = nothing to say, the value is sendable. Any other string goes under the field. */
export function validateStockValue(action: StockAction, raw: string): string | null {
  const range = strings.admin.stock.range
  const trimmed = raw.trim()

  // Both actions need a number: an empty field is not “change nothing”, it is an unfinished form.
  if (trimmed === '') return range.empty
  if (!/^\d+$/.test(trimmed)) return range.notWhole

  const { min, max } = stockLimits[action]
  const value = Number(trimmed)
  if (value < min) return range.below.replace('{min}', String(min))
  if (value > max) return range.above.replace('{max}', String(max))
  return null
}

/**
 * Whether this stocktake *lowers* the quantity — the case that needs a second click. A missing
 * value on either side is not treated as a reduction: the dialog cannot promise a comparison it
 * does not have, and the gateway still answers for the value that is sent.
 */
export function lowersOnHand(current: number | null, next: number): boolean {
  return current !== null && next < current
}
