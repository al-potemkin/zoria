import { describe, expect, it } from 'vitest'
import { toTiles } from '@/features/catalogue/mappers'
import type { CatalogItemDto } from '@/features/catalogue/filters'

/** Shaped from `CatalogItemResponse` in the product snapshot. */
const item: CatalogItemDto = {
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  gender: 'WOMEN',
  mainImage: 'https://cdn.example/1.jpg',
  minPrice: 3200,
  volumes: [30, 50, 100],
  inStock: true,
}

describe('toTiles', () => {
  it('maps a catalogue item to the tile view model', () => {
    expect(toTiles([item])).toEqual([
      {
        id: 'p-1',
        name: 'Écharde',
        brand: 'Maison Zoria',
        image: 'https://cdn.example/1.jpg',
        fromPrice: 3200,
        volumes: [30, 50, 100],
        inStock: true,
      },
    ])
  })

  it('skips an item without an id — it cannot link anywhere', () => {
    expect(toTiles([{ name: 'Broken' }, item])).toHaveLength(1)
  })

  it('degrades instead of breaking when optional fields are missing', () => {
    expect(toTiles([{ id: 'p-2' }])).toEqual([
      { id: 'p-2', name: '', brand: '', image: '', fromPrice: undefined, volumes: [], inStock: false },
    ])
  })

  it('treats a missing inStock flag as unavailable (never shown as purchasable)', () => {
    expect(toTiles([{ id: 'p-3', inStock: undefined }])[0]?.inStock).toBe(false)
  })

  it('handles a missing content array', () => {
    expect(toTiles(undefined)).toEqual([])
  })
})
