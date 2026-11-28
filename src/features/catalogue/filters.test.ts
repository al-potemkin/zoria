import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, activeSort, parseFilters, toApiQuery, writeFilters } from '@/features/catalogue/filters'

const search = (init: string) => new URLSearchParams(init)

describe('parseFilters', () => {
  it('returns the defaults for an empty query', () => {
    const filters = parseFilters(search(''))

    expect(filters).toEqual({
      brand: [],
      gender: [],
      scent: [],
      volume: [],
      priceMin: undefined,
      priceMax: undefined,
      inStock: false,
      sort: undefined,
      page: 1,
    })
  })

  it('reads repeated params as arrays and drops duplicates and blanks', () => {
    const filters = parseFilters(search('brand=Dior&brand=Chanel&brand=Dior&brand=&volume=30&volume=50'))

    expect(filters.brand).toEqual(['Dior', 'Chanel'])
    expect(filters.volume).toEqual([30, 50])
  })

  it('keeps the enum values it is given and ignores junk numbers', () => {
    const filters = parseFilters(search('gender=WOMEN&scent=WOODY&volume=abc&volume=-5&volume=10'))

    expect(filters.gender).toEqual(['WOMEN'])
    expect(filters.scent).toEqual(['WOODY'])
    expect(filters.volume).toEqual([10])
  })

  it('accepts only the four documented sort values', () => {
    expect(parseFilters(search('sort=PRICE_ASC')).sort).toBe('PRICE_ASC')
    expect(parseFilters(search('sort=PRICE_DESC')).sort).toBe('PRICE_DESC')
    expect(parseFilters(search('sort=NAME')).sort).toBe('NAME')
    expect(parseFilters(search('sort=HACK')).sort).toBeUndefined()
  })

  it('ignores an empty or negative price and a nonsense page', () => {
    const filters = parseFilters(search('priceMin=&priceMax=-10&page=abc'))

    expect(filters.priceMin).toBeUndefined()
    expect(filters.priceMax).toBeUndefined()
    expect(filters.page).toBe(1)
  })

  it('reads inStock=true only as true', () => {
    expect(parseFilters(search('inStock=true')).inStock).toBe(true)
    expect(parseFilters(search('inStock=false')).inStock).toBe(false)
  })
})

describe('writeFilters', () => {
  it('omits the defaults so /catalogue stays clean', () => {
    expect(writeFilters(parseFilters(search(''))).toString()).toBe('')
  })

  it('round-trips a full selection', () => {
    const query = 'brand=Dior&brand=Chanel&gender=WOMEN&scent=WOODY&scent=FRESH&volume=30&volume=100&priceMin=500&priceMax=3000&inStock=true&sort=PRICE_DESC&page=3'

    expect(writeFilters(parseFilters(search(query))).toString()).toBe(query)
  })

  it('does not put NEWEST or page 1 in the URL', () => {
    const filters = parseFilters(search('sort=NEWEST&page=1'))

    expect(writeFilters(filters).toString()).toBe('')
  })
})

describe('toApiQuery', () => {
  it('maps the 1-based URL page to the 0-based API page and always sends the size', () => {
    const query = toApiQuery(parseFilters(search('page=3')))

    expect(query.page).toBe(2)
    expect(query.size).toBe(PAGE_SIZE)
  })

  it('sends nothing the user did not choose', () => {
    expect(toApiQuery(parseFilters(search('')))).toEqual({
      brand: undefined,
      gender: undefined,
      scent: undefined,
      volume: undefined,
      priceMin: undefined,
      priceMax: undefined,
      inStock: undefined,
      page: 0,
      size: PAGE_SIZE,
      sort: undefined,
    })
  })

  it('keeps the wire names of the contract', () => {
    const query = toApiQuery(
      parseFilters(search('brand=Dior&gender=MEN&scent=AMBER&volume=50&priceMin=100&priceMax=900&inStock=true&sort=NAME&page=2')),
    )

    expect(query).toMatchObject({
      brand: ['Dior'],
      gender: ['MEN'],
      scent: ['AMBER'],
      volume: [50],
      priceMin: 100,
      priceMax: 900,
      inStock: true,
      sort: 'NAME',
      page: 1,
    })
  })

  it('lets the backend apply its own default sort', () => {
    expect(toApiQuery(parseFilters(search(''))).sort).toBeUndefined()
    expect(activeSort(parseFilters(search('')))).toBe('NEWEST')
  })
})
