import { describe, expect, it } from 'vitest'
import {
  MAX_PAGE_SIZE,
  defaultFilters,
  parseStockFilters,
  toWireQuery,
  writeStockFilters,
  type StockFilters,
} from '@/features/admin/stock/filters'

const search = (raw: string): URLSearchParams => new URLSearchParams(raw)
const read = (raw: string): StockFilters => parseStockFilters(search(raw))

describe('parseStockFilters', () => {
  it('starts from the defaults on a bare address', () => {
    expect(read('')).toEqual(defaultFilters)
  })

  it('reads page and size when both are set', () => {
    expect(read('page=3&size=50')).toEqual({ productId: undefined, page: 3, size: 50 })
  })

  it('trims the productId, because it is pasted', () => {
    expect(read('productId=%209f1c%20').productId).toBe('9f1c')
  })

  it('drops an empty productId', () => {
    expect(read('productId=').productId).toBeUndefined()
  })

  it('ignores a size the endpoint would refuse instead of sending it', () => {
    // `?size=9999` is above the documented maximum: loading the defaults is better than a 400.
    expect(read('size=9999').size).toBe(defaultFilters.size)
    expect(read('size=zero').size).toBe(defaultFilters.size)
    expect(read('size=-5').size).toBe(defaultFilters.size)
  })

  it('ignores a page that is not a page number', () => {
    expect(read('page=0').page).toBe(1)
    expect(read('page=1.5').page).toBe(1)
  })
})

describe('writeStockFilters', () => {
  it('writes nothing for the defaults, so a plain link stays plain', () => {
    expect(writeStockFilters(defaultFilters).toString()).toBe('')
  })

  it('round-trips a filtered state', () => {
    const filters: StockFilters = { productId: 'p-7', page: 4, size: 100 }
    expect(read(writeStockFilters(filters).toString())).toEqual(filters)
  })
})

describe('toWireQuery', () => {
  it('counts pages from zero, which is what the endpoint asks for', () => {
    expect(toWireQuery({ page: 1, size: 20 })).toEqual({ page: 0, size: 20 })
    expect(toWireQuery({ productId: 'p-7', page: 3, size: 50 })).toEqual({
      page: 2,
      size: 50,
      productId: 'p-7',
    })
  })

  it('never sends a size above the documented maximum', () => {
    expect(toWireQuery({ page: 1, size: 500 }).size).toBe(MAX_PAGE_SIZE)
  })
})
