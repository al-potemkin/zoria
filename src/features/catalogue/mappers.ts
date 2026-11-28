import type { CatalogItemDto } from '@/features/catalogue/filters'

/**
 * DTO → view model. Page components never touch the DTO shape (AGENTS.md §5), which also
 * keeps the "everything is optional in the spec" problem out of the markup.
 *
 * A tile without an `id` cannot be a link to the product page, so it is skipped rather
 * than rendered broken; everything else degrades to "no image", "no price", "no volumes".
 */
export type CatalogueTile = {
  id: string
  name: string
  brand: string
  image: string
  /** `minPrice` from the backend for the active filters — never recomputed here. */
  fromPrice?: number
  volumes: number[]
  inStock: boolean
}

export function toTiles(items: CatalogItemDto[] | undefined): CatalogueTile[] {
  const tiles: CatalogueTile[] = []

  for (const item of items ?? []) {
    if (!item.id) continue
    tiles.push({
      id: item.id,
      name: item.name ?? '',
      brand: item.brand ?? '',
      image: item.mainImage ?? '',
      fromPrice: typeof item.minPrice === 'number' ? item.minPrice : undefined,
      volumes: (item.volumes ?? []).filter((volume) => typeof volume === 'number'),
      inStock: item.inStock === true,
    })
  }

  return tiles
}
