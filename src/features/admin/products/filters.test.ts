import { describe, expect, it } from 'vitest'
import {
  defaultFilters,
  MAX_PAGE_SIZE,
  PAGE_SIZES,
  parseProductFilters,
  toWireQuery,
  writeProductFilters,
} from './filters'

/**
 * The products panel has **`page` and `size` and nothing else**, and that is a decision rather than an
 * absence: the requirements rule out a filter for this list ("no «active / hidden» filter", no text
 * search), and `GET /api/products` carries the storefront's facet parameters (`brand`, `scent`,
 * `priceMin`, `sort`), which are not this screen's contract. A test therefore checks that no other
 * parameter is ever read or written — the panel cannot acquire a filter by accident.
 */
describe('product table state', () => {
  it('starts on the first page with the smallest page size', () => {
    expect(parseProductFilters(new URLSearchParams())).toEqual(defaultFilters)
    expect(defaultFilters).toEqual({ page: 1, size: 20 })
  })

  it('reads the page and the size somebody pasted in', () => {
    expect(parseProductFilters(new URLSearchParams('page=3&size=100'))).toEqual({ page: 3, size: 100 })
  })

  /** `?size=9999` would make the gateway answer `400`; a typo in an address bar is not that. */
  it.each(['size=9999', 'size=0', 'size=-1', 'size=abc', 'size=25', 'page=0', 'page=-2', 'page=x'])(
    'ignores %s instead of forwarding it',
    (search) => {
      const parsed = parseProductFilters(new URLSearchParams(search))

      expect(PAGE_SIZES as readonly number[]).toContain(parsed.size)
      expect(parsed.page).toBeGreaterThanOrEqual(1)
    },
  )

  it('does not learn a filter from the address bar', () => {
    const parsed = parseProductFilters(new URLSearchParams('brand=Dior&gender=MEN&sort=price,in&inStock=true'))

    expect(Object.keys(parsed).sort()).toEqual(['page', 'size'])
  })

  it('sends the page zero-based and the size inside the contract’s ceiling', () => {
    expect(toWireQuery({ page: 1, size: 20 })).toEqual({ page: 0, size: 20 })
    expect(toWireQuery({ page: 4, size: 100 })).toEqual({ page: 3, size: 100 })
    expect(toWireQuery({ page: 0, size: MAX_PAGE_SIZE + 500 })).toEqual({ page: 0, size: MAX_PAGE_SIZE })
  })

  /** Defaults are not written: the first page keeps the panel's own clean address. */
  it('writes nothing for the state it started in', () => {
    expect(writeProductFilters(defaultFilters).toString()).toBe('')
    expect(writeProductFilters({ page: 2, size: 50 }).toString()).toBe('page=2&size=50')
  })

  it('offers the round page sizes and no illegal one', () => {
    expect(PAGE_SIZES).toEqual([20, 50, 100])
    expect(Math.max(...PAGE_SIZES)).toBe(MAX_PAGE_SIZE)
  })
})
