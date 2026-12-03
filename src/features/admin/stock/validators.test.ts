import { describe, expect, it } from 'vitest'
import { lowersOnHand, stockLimits, validateStockValue } from '@/features/admin/stock/validators'
import { strings } from '@/lib/strings'

/**
 * The two ranges come from `docs/backend/openapi/inventory-service.json`: `ReceiveStockRequest`
 * 1…1 000 000, `SetOnHandRequest` 0…10 000 000. They are checked here only to stop a typo
 * before a request; the gateway checks them again and wins.
 */
describe('validateStockValue', () => {
  it('accepts the value at each end of each range', () => {
    expect(validateStockValue('receive', '1')).toBeNull()
    expect(validateStockValue('receive', '1000000')).toBeNull()
    expect(validateStockValue('setOnHand', '0')).toBeNull()
    expect(validateStockValue('setOnHand', '10000000')).toBeNull()
  })

  it('refuses what is one step outside', () => {
    expect(validateStockValue('receive', '0')).toBe(strings.admin.stock.range.below.replace('{min}', '1'))
    expect(validateStockValue('receive', '1000001')).toBe(
      strings.admin.stock.range.above.replace('{max}', '1000000'),
    )
    expect(validateStockValue('setOnHand', '10000001')).not.toBeNull()
  })

  it('asks for a number when there is nothing', () => {
    expect(validateStockValue('setOnHand', '')).toBe(strings.admin.stock.range.empty)
    expect(validateStockValue('setOnHand', '   ')).toBe(strings.admin.stock.range.empty)
  })

  it('refuses a fraction, a negative and a word — the field is a count of units', () => {
    for (const raw of ['12,5', '12.5', '-5', 'десять', '1e3']) {
      expect(validateStockValue('receive', raw)).toBe(strings.admin.stock.range.notWhole)
    }
  })

  it('tolerates the spaces a copy-paste brings', () => {
    expect(validateStockValue('receive', ' 50 ')).toBeNull()
  })

  it('quotes the range it actually used', () => {
    // A message that says the wrong limit is worse than no message.
    expect(validateStockValue('receive', '2000000')).toContain('1000000')
    expect(validateStockValue('setOnHand', '20000000')).toContain('10000000')
    expect(stockLimits.receive.min).toBe(1)
    expect(stockLimits.setOnHand.min).toBe(0)
  })
})

describe('lowersOnHand', () => {
  it('is a reduction only when the new number is really smaller', () => {
    expect(lowersOnHand(40, 39)).toBe(true)
    expect(lowersOnHand(40, 40)).toBe(false)
    expect(lowersOnHand(40, 41)).toBe(false)
  })

  /** A row whose number is missing cannot be compared; the dialog says nothing and the gateway
      still answers for the value that is sent. */
  it('says nothing when there is nothing to compare with', () => {
    expect(lowersOnHand(null, 0)).toBe(false)
  })
})
