import { Link } from 'react-router'
import { ProductImage } from '@/components/ui/ProductImage'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import type { CatalogueTile } from '@/features/catalogue/mappers'

/**
 * One product in the grid. The whole tile is the link (requirements §1) — there is no
 * button inside it, so no nested-interactive problem. `inStock=false` keeps the tile
 * linked (the product page stays reachable) but looks inactive and says «Нет в наличии».
 */
export function ProductTile({ tile }: { tile: CatalogueTile }) {
  const inactive = !tile.inStock
  const alt = strings.catalogue.imageAlt
    .replace('{name}', tile.name)
    .replace('{brand}', tile.brand)

  return (
    <Link
      to={`/products/${tile.id}`}
      aria-label={`${tile.brand} ${tile.name}`.trim()}
      className={`group flex flex-col gap-3 ${inactive ? 'text-muted' : 'text-ink'}`}
    >
      <div className="relative">
        <ProductImage
          src={tile.image}
          alt={alt}
          className={`transition-opacity ${inactive ? 'opacity-45' : 'group-hover:opacity-90'}`}
        />
        {inactive ? (
          <span className="absolute top-2 left-2 bg-ivory px-2 py-1 text-[11px] tracking-wide text-muted">
            {strings.catalogue.inStockPlate}
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        {tile.brand ? (
          <span className="text-[11px] uppercase tracking-[0.2em]">{tile.brand}</span>
        ) : null}
        <span className="font-serif text-lg leading-snug">{tile.name}</span>

        {tile.volumes.length > 0 ? (
          <span className="text-sm text-muted">
            {tile.volumes.join(' · ')} {strings.catalogue.ml}
          </span>
        ) : null}

        {tile.fromPrice !== undefined ? (
          <span className={`text-sm ${inactive ? '' : 'text-accent'}`}>
            {strings.catalogue.fromPrice} {formatPrice(tile.fromPrice)}
          </span>
        ) : null}
      </div>
    </Link>
  )
}
