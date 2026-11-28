import { useState } from 'react'
import { Link } from 'react-router'
import { ProductImage } from '@/components/ui/ProductImage'
import { Price } from '@/components/ui/Price'
import { TileQuickAdd } from '@/features/catalogue/TileQuickAdd'
import { strings } from '@/lib/strings'
import type { CatalogueTile } from '@/features/catalogue/mappers'

/**
 * One product in the grid. The whole card is one link (requirements §1) — the quick-add
 * panel is its sibling, never its child, so a button is never nested inside a link.
 *
 * `inStock=false` keeps the tile linked (the product page stays reachable) but looks
 * inactive, and offers no panel: nothing can be added.
 *
 * The caption is one two-line block reading «Brand Name». The price is the last line, set to
 * the left directly under the name. Two lines are reserved for the caption, so the money of
 * every tile in a row still lands on one line even when a name is short — the alignment comes
 * from the reservation, not from a gap inflated to push the price down. «от» appears only when
 * several volumes hide several prices; when nothing can be bought, the availability sentence
 * takes the price's place — stated once, not twice.
 */
export function ProductTile({ tile }: { tile: CatalogueTile }) {
  /** Resting pointer or keyboard focus on the card. */
  const [resting, setResting] = useState(false)
  /** Once a card has been rested on, its panel stays mounted and only hides. */
  const [seen, setSeen] = useState(false)

  const inactive = !tile.inStock
  const open = resting && !inactive

  const show = () => {
    setResting(true)
    setSeen(true)
  }
  const hide = () => setResting(false)

  const alt = strings.catalogue.imageAlt
    .replace('{name}', tile.name)
    .replace('{brand}', tile.brand)

  const manyVolumes = tile.volumes.length > 1
  const money = inactive ? (
    strings.catalogue.inStockPlate
  ) : tile.fromPrice === undefined ? null : (
    <Price
      value={tile.fromPrice}
      prefix={manyVolumes ? strings.catalogue.fromPrice : undefined}
      className="text-accent"
    />
  )

  return (
    <div
      className="group relative flex"
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(event) => {
        // A menu opened by keyboard needs the same way out every other menu has.
        if (event.key === 'Escape') setResting(false)
      }}
    >
      <Link
        to={`/products/${tile.id}`}
        aria-label={`${tile.brand} ${tile.name}`.trim()}
        className={`flex flex-1 flex-col ${inactive ? 'text-muted' : 'text-ink'}`}
      >
        <ProductImage
          ratio="square"
          src={tile.image}
          alt={alt}
          className={`transition-opacity ${inactive ? 'opacity-45' : 'group-hover:opacity-90'}`}
        />

        {/* Two lines are what the caption is allowed to take; a longer name is clamped so one
            tile cannot stretch a row, and the two lines stay reserved so a short name does not
            lift its price out of the row's line. The brand and the name are one and the same
            serif and size — the brand is quieter by colour only — and the lines sit close
            enough to read as a single caption. */}
        <p className="mt-2 line-clamp-2 min-h-[2.4em] font-serif text-lg leading-[1.2]">
          {tile.brand ? (
            /* The margin is the typographic gap; the space is for anyone selecting the text —
               the caption must read «brand name», not «brandname». */
            <span className="mr-1.5 text-muted">{tile.brand}</span>
          ) : null}{' '}
          <span>{tile.name}</span>
        </p>

        {/* A tile shows the price of the cheapest volume the backend reports for it, with «от»
            in front when the perfume has several volumes and therefore several prices. A tile
            with one volume shows the price alone — «от» would promise a range that is not
            there. Nothing is recomputed here. */}
        {money ? <p className="flex items-baseline gap-2 pt-1 text-sm text-muted">{money}</p> : null}
      </Link>

      {seen && !inactive ? (
        <div
          className={`absolute inset-x-0 top-full z-30 mt-2 border border-sand bg-ivory p-3 shadow-soft transition-opacity duration-200 motion-reduce:transition-none pointer-coarse:hidden ${
            open ? 'visible opacity-100' : 'invisible opacity-0'
          }`}
        >
          <TileQuickAdd tile={tile} />
        </div>
      ) : null}
    </div>
  )
}
