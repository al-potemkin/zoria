import { Link } from 'react-router'
import { ProductImage } from '@/components/ui/ProductImage'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import type { CatalogueTile } from '@/features/catalogue/mappers'

/**
 * One product in the grid. The whole tile is the link (requirements §1) — there is no
 * button inside it, so no nested-interactive problem. `inStock=false` keeps the tile
 * linked (the product page stays reachable) but looks inactive.
 *
 * The caption is one two-line block reading «Brand Name», and the line under it is always
 * the same pair: the volumes on the left, the money on the right. «от» appears only when
 * several volumes hide several prices; when nothing can be bought, the availability
 * sentence takes the price's place — stated once, not twice.
 */
export function ProductTile({ tile }: { tile: CatalogueTile }) {
  const inactive = !tile.inStock
  const alt = strings.catalogue.imageAlt
    .replace('{name}', tile.name)
    .replace('{brand}', tile.brand)

  const volumes =
    tile.volumes.length > 0 ? `${tile.volumes.join(' · ')} ${strings.catalogue.ml}` : ''
  const price =
    tile.fromPrice === undefined
      ? ''
      : tile.volumes.length === 1
        ? formatPrice(tile.fromPrice)
        : `${strings.catalogue.fromPrice} ${formatPrice(tile.fromPrice)}`
  const money = inactive ? strings.catalogue.inStockPlate : price

  return (
    <Link
      to={`/products/${tile.id}`}
      aria-label={`${tile.brand} ${tile.name}`.trim()}
      className={`group flex flex-col gap-2 ${inactive ? 'text-muted' : 'text-ink'}`}
    >
      <ProductImage
        ratio="square"
        src={tile.image}
        alt={alt}
        className={`transition-opacity ${inactive ? 'opacity-45' : 'group-hover:opacity-90'}`}
      />

      {/*
        Two lines are always allotted, however many the caption needs: that is what keeps the
        volume/price line of every tile in a row at the same height. The reservation is written
        in `em` — two lines of this text's own leading — so it stays exact if the type scale
        moves. The brand and the name are set in one and the same serif and size, the brand
        quieter by colour only, and the two lines sit close enough to read as one caption.
      */}
      <p className="line-clamp-2 min-h-[2.4em] font-serif text-lg leading-[1.2]">
        {tile.brand ? (
          /* The margin is the typographic gap; the space is for anyone selecting the text —
             the caption must read «brand name», not «brandname». */
          <span className="mr-1.5 text-muted">{tile.brand}</span>
        ) : null}{' '}
        <span>{tile.name}</span>
      </p>

      {volumes || money ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted">
          {volumes ? <span>{volumes}</span> : null}
          {money ? (
            <span className={`whitespace-nowrap ${inactive ? '' : 'text-accent'}`}>{money}</span>
          ) : null}
        </p>
      ) : null}
    </Link>
  )
}
