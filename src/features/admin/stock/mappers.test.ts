import { describe, expect, it } from 'vitest'
import { toStockRow, toStockView } from '@/features/admin/stock/mappers'
import type { StockItemDto, StockPageDto } from '@/features/admin/stock/api'

/** The wire shape of `StockItemResponse`; every field is optional in the contract. */
const position = (over: StockItemDto = {}): StockItemDto => ({
  sku: 'DIOR-SAUV-100',
  productId: 'p-1',
  onHand: 40,
  reserved: 5,
  available: 35,
  updatedAt: '2026-12-02T10:15:00Z',
  ...over,
})

describe('toStockRow', () => {
  it('carries the six values the table shows', () => {
    expect(toStockRow(position())).toEqual({
      sku: 'DIOR-SAUV-100',
      productId: 'p-1',
      onHand: 40,
      reserved: 5,
      available: 35,
      updatedAt: '2026-12-02T10:15:00Z',
    })
  })

  it('turns every missing field into a value the row can print', () => {
    expect(toStockRow({})).toEqual({
      sku: '',
      productId: '',
      onHand: null,
      reserved: null,
      available: null,
      updatedAt: '',
    })
  })

  /**
   * `available` is the backend's own number (requirements, "Stock Panel"). Mapping `onHand -
   * reserved` here would be the recalculation the rules forbid — and it would silently disagree
   * with the service that owns the number.
   */
  it('does not recompute availability from the other two columns', () => {
    expect(toStockRow(position({ available: 12 })).available).toBe(12)
    // A position the service sent without `available` stays without it.
    expect(toStockRow({ sku: 'DIOR-SAUV-100', onHand: 40, reserved: 5 }).available).toBeNull()
  })

  it('keeps a zero, which is a state and not a missing value', () => {
    expect(toStockRow(position({ onHand: 0, reserved: 0, available: 0 })).available).toBe(0)
  })
})

describe('toStockView', () => {
  const page = (over: Partial<StockPageDto> = {}): StockPageDto => ({
    content: [position()],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    ...over,
  })

  it('keeps the paging metadata as the backend counted it', () => {
    const view = toStockView(page({ page: 2, size: 50, totalElements: 120, totalPages: 3 }))

    expect(view).toMatchObject({ page: 2, size: 50, totalElements: 120, totalPages: 3 })
    expect(view.rows).toHaveLength(1)
  })

  it('reads a missing list as an empty one', () => {
    expect(toStockView({}).rows).toEqual([])
  })
})
