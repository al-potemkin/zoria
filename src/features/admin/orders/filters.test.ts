import { describe, expect, it } from 'vitest'
import {
  MAX_PAGE_SIZE,
  PAGE_SIZES,
  defaultFilters,
  parseFilters,
  toWireQuery,
  writeOrderFilters,
} from '@/features/admin/orders/filters'

/** The URL as the address bar would hold it. */
const search = (value: string) => new URLSearchParams(value)

describe('orders filters — reading the URL', () => {
  it('starts on the first page of the whole list', () => {
    expect(parseFilters(search(''))).toEqual(defaultFilters)
  })

  it('reads the status, the page and the page size', () => {
    const filters = parseFilters(search('status=RETURN_REQUESTED&page=3&size=50'))

    expect(filters).toEqual({ status: 'RETURN_REQUESTED', page: 3, size: 50 })
  })

  /**
   * A hand-edited address is not a reason for an error screen, and passing a value outside the
   * endpoint's enum would be exactly that: `400`. The status filter is dropped and the manager sees
   * the whole list. (A status *inside* an order is a different case — that one is rendered as it
   * came, because it is a fact about the backend and not a typo in the URL.)
   */
  it('drops a status the contract does not know', () => {
    expect(parseFilters(search('status=IN_TRANSIT')).status).toBeUndefined()
  })

  it('ignores a page or a size that is not a page the panel can show', () => {
    expect(parseFilters(search('page=0&size=100'))).toEqual(defaultFilters)
    expect(parseFilters(search('page=-4&size=abc')).page).toBe(defaultFilters.page)
  })

  it('offers no page size above the ceiling of the endpoint', () => {
    expect(PAGE_SIZES.every((size) => size <= MAX_PAGE_SIZE)).toBe(true)
  })
})

describe('orders filters — writing the URL back', () => {
  it('writes nothing for the state the panel starts in', () => {
    expect(writeOrderFilters(defaultFilters).toString()).toBe('')
  })

  it('keeps the state a link can be rebuilt from', () => {
    const url = writeOrderFilters({ status: 'PAID', page: 2, size: 50 })

    expect(parseFilters(url)).toEqual({ status: 'PAID', page: 2, size: 50 })
  })
})

describe('orders filters — the wire', () => {
  it('numbers pages from zero, as the gateway does', () => {
    expect(toWireQuery({ page: 1, size: 20 }).page).toBe(0)
    expect(toWireQuery({ page: 3, size: 20 }).page).toBe(2)
  })

  it('sends no status at all when no filter is chosen', () => {
    // `undefined` and not 'undefined': `lib/api.ts` drops the key, so the endpoint sees an
    // unfiltered list rather than a parameter it would reject.
    expect(toWireQuery({ page: 1, size: 20 })).toEqual({ page: 0, size: 20, status: undefined })
  })

  it('never asks for more rows than the contract allows', () => {
    expect(toWireQuery({ page: 1, size: 5000 }).size).toBe(MAX_PAGE_SIZE)
  })
})
