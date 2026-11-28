import { describe, expect, it } from 'vitest'
import { pluralRu } from '@/lib/plural'

const forms = ['товар', 'товара', 'товаров'] as const

describe('pluralRu', () => {
  it.each([
    [1, 'товар'],
    [2, 'товара'],
    [5, 'товаров'],
    [11, 'товаров'],
    [14, 'товаров'],
    [21, 'товар'],
    [22, 'товара'],
    [25, 'товаров'],
    [101, 'товар'],
    [111, 'товаров'],
    [1000, 'товаров'],
    [0, 'товаров'],
  ])('%d → %s', (count, expected) => {
    expect(pluralRu(count, forms)).toBe(expected)
  })
})
