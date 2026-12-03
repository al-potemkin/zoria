import { describe, expect, it } from 'vitest'
import type { CatalogItemDto } from './api'
import { emptyProductView, toProductRow, toProductView, toRowDetail } from './mappers'

/**
 * The two view models of the products panel. What is being protected here is one sentence from the
 * screen's own comment: **a number this app invented is worse than «—»**. A manager who reads «0 из 0
 * вариантов» will hide a perfume that is fine.
 */
const row: CatalogItemDto = {
  id: 'p-1',
  name: 'Ночной ирис',
  brand: 'Zoria',
  gender: 'WOMEN',
  mainImage: 'https://cdn.example/iris.jpg',
  active: true,
  volumes: [30, 50],
}

/**
 * One field of that row replaced by something the gateway has no business sending. The cast is the
 * point of these tests: the contract says `name: string`, and the mapper has to survive an answer that
 * does not.
 */
function broken(field: string, value: unknown): CatalogItemDto {
  return { ...row, [field]: value } as CatalogItemDto
}

describe('the products list becomes rows', () => {
  it('carries the fields the table shows', () => {
    expect(toProductRow(row)).toEqual({
      id: 'p-1',
      name: 'Ночной ирис',
      brand: 'Zoria',
      gender: 'WOMEN',
      mainImage: 'https://cdn.example/iris.jpg',
      active: true,
      volumes: [30, 50],
    })
  })

  /** `CatalogItemResponse.active` is optional in the spec and a customer's row does not have it. */
  it.each([
    ['a hidden product', false, false],
    ['a product whose answer never said', undefined, null],
  ] as const)('reads %s as %s rather than as the other one', (_name, sent, expected) => {
    expect(toProductRow({ ...row, active: sent }).active).toBe(expected)
  })

  it.each([
    ['name', 'name'],
    ['brand', 'brand'],
    ['mainImage', 'mainImage'],
    ['gender', 'gender'],
  ] as const)('reads a blank %s as nothing rather than as a space', (_label, field) => {
    expect(toProductRow(broken(field, '   '))[field]).toBeNull()
    expect(toProductRow(broken(field, undefined))[field]).toBeNull()
  })

  /** The order is the backend's; «30 / 50 / 75» is the manager's reading order, not ours to sort. */
  it('keeps the volumes as they arrived and drops what is not a number', () => {
    expect(toProductRow({ ...row, volumes: [75, 30, 50] }).volumes).toEqual([75, 30, 50])
    expect(toProductRow(broken('volumes', [30, undefined, Number.NaN, '50'])).volumes).toEqual([30])
    expect(toProductRow(broken('volumes', undefined)).volumes).toEqual([])
  })
})

describe('the products page becomes a table', () => {
  const item = { id: 'p-1', name: 'Ночной ирис', volumes: [30] }

  it('shows nothing at all before the gateway has answered', () => {
    expect(toProductView(undefined)).toEqual(emptyProductView)
  })

  it('reads the page and the ceiling out of the wrapper', () => {
    const view = toProductView({ content: [item, item], page: 2, size: 20, totalElements: 44, totalPages: 3 })

    expect(view.rows).toHaveLength(2)
    expect([view.page, view.size, view.totalElements, view.totalPages]).toEqual([2, 20, 44, 3])
  })

  it('survives a `content` that is not a list', () => {
    expect(toProductView({ content: null as never, page: 0, size: 20 }).rows).toEqual([])
  })

  it.each([
    ['page', 'page'],
    ['size', 'size'],
    ['totalElements', 'totalElements'],
    ['totalPages', 'totalPages'],
  ] as const)('prints nothing when the wrapper has no %s', (_label, field) => {
    expect(toProductView({ content: [item], [field]: undefined })[field]).toBeNull()
    expect(toProductView({ content: [item], [field]: 'три' as never })[field]).toBeNull()
  })
})

describe('the one-product read adds the variant and updated columns', () => {
  /** Before the read has answered there is nothing to print — and the table does print nothing. */
  it('says nothing when the row detail has not arrived', () => {
    expect(toRowDetail(undefined)).toBeNull()
  })

  it('counts the active volumes out of the ones that spoke', () => {
    const detail = toRowDetail({
      id: 'p-1',
      updatedAt: '2026-11-20T10:00:00Z',
      variants: [
        { sku: 'IRIS-30', price: 1800, active: true },
        { sku: 'IRIS-50', price: 2600, active: false },
        { sku: 'IRIS-75', price: 3400, active: true },
      ],
    })

    expect(detail).toEqual({ activeVariants: 2, totalVariants: 3, updatedAt: '2026-11-20T10:00:00Z' })
  })

  /**
   * The strict one. A product whose third variant never said whether it is live has an **unknown**
   * number of active volumes, not two: `undefined` is not `false`.
   */
  it('refuses to count the active volumes when a variant did not answer', () => {
    const detail = toRowDetail({
      variants: [{ sku: 'IRIS-30', price: 1800, active: true }, { sku: 'IRIS-50', price: 2600 }],
    })

    expect(detail).toEqual({ activeVariants: null, totalVariants: 2, updatedAt: null })
  })

  /** `0 из 0` would be a claim about the warehouse; «—» is the truth. A product that answered with an
   *  empty variant list is the one case where zero is a number the backend did say. */
  it('invents neither a total nor a date when the product did not carry them', () => {
    expect(toRowDetail({ id: 'p-1' })).toEqual({ activeVariants: null, totalVariants: null, updatedAt: null })
    expect(toRowDetail({ variants: [], updatedAt: '   ' })).toEqual({
      activeVariants: 0,
      totalVariants: 0,
      updatedAt: null,
    })
  })
})
