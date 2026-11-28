import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ProductImage } from '@/components/ui/ProductImage'
import { Price } from '@/components/ui/Price'
import { TileQuickAdd } from '@/features/catalogue/TileQuickAdd'
import { strings } from '@/lib/strings'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import type { ProductVariantView } from '@/features/product-details/mappers'

/**
 * How long the panel survives an excursion. The cursor crosses a hair of empty space on its
 * way from the card to the panel, and a panel that vanishes the moment it does is a panel
 * nobody can use with a mouse.
 */
const leaveGraceMs = 160

type ProductTileProps = {
  tile: CatalogueTile
  /**
   * The hover offer — sizes and «В корзину». It is on where buying from the grid makes sense
   * (the catalogue) and off where the card is only a way to the product (the home page).
   */
  quickAdd?: boolean
  /**
   * A row of the grid reserves two caption lines so that the prices of that row land on one
   * line even when a name is short. A page that shows a few cards does not need the row and
   * keeps the price directly under the name instead.
   */
  reserveCaptionLines?: boolean
}

/**
 * One product in the grid. The whole card is one link (requirements §1) — the quick-add
 * panel is its sibling, never its child, so a button is never nested inside a link.
 *
 * `inStock=false` keeps the tile linked (the product page stays reachable) but looks
 * inactive, and offers no panel: nothing can be added.
 *
 * The caption is two lines: the name first, in the serif it is sold by, the brand under it in
 * Inter and in upper case (owner request) — the voice this app writes brands in, quieter by
 * colour as well. The price is the line under them, set to the
 * left. «от» appears only when several volumes hide several prices and nothing has been
 * picked; when nothing can be bought, the price line gives way to
 * the plate on the photograph — the availability of a perfume is said **once**, and the
 * photograph is where the eye already is.
 *
 * The price is the price of the card as a whole until the panel is asked for a size: hovering
 * a size in the list wears that size's price, and choosing one keeps it — through the panel
 * closing, through the pointer leaving the card and coming back (owner request). A choice is
 * a decision, not a hover; only a size the shop can no longer ship replaces it.
 */
export function ProductTile({
  tile,
  quickAdd = true,
  reserveCaptionLines = true,
}: ProductTileProps) {
  /** Resting pointer or keyboard focus on the card. */
  const [resting, setResting] = useState(false)
  /** Once a card has been rested on, its panel stays mounted and only hides. */
  const [seen, setSeen] = useState(false)
  /** Size whose price the card is wearing because the pointer is on it. */
  const [preview, setPreview] = useState<ProductVariantView | null>(null)
  /** Size the customer chose; it is theirs until they choose another (see `hide`). */
  const [chosen, setChosen] = useState<ProductVariantView | null>(null)
  const grace = useRef<number | null>(null)
  const card = useRef<HTMLAnchorElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const inactive = !tile.inStock
  const open = resting && !inactive

  useEffect(
    () => () => {
      if (grace.current !== null) window.clearTimeout(grace.current)
    },
    [],
  )

  const show = () => {
    if (grace.current !== null) {
      window.clearTimeout(grace.current)
      grace.current = null
    }
    setResting(true)
    setSeen(true)
  }

  /**
   * A panel that is closing is closed for a keyboard, a screen reader and a pointer from the
   * first frame of its fade (`aria-hidden`, `pointer-events-none`), so it must not be holding
   * the focus while it fades. What the arrows or the click had landed on goes back to the
   * card — the thing the customer can still see. Before the panel learned to fade, the browser
   * did this by itself at the moment `visibility` was switched off; the fade only moved that
   * moment to the end of the animation.
   */
  const releaseFocus = () => {
    const focused = document.activeElement
    if (focused !== document.body && panel.current?.contains(focused)) {
      card.current?.focus({ preventScroll: true })
    }
  }

  /** The pointer may only be passing through the gap on its way to the panel. */
  const hide = () => {
    if (grace.current !== null) return
    grace.current = window.setTimeout(() => {
      grace.current = null
      releaseFocus()
      setResting(false)
      // Looking is not choosing, so the price the pointer was wearing is given back — while
      // the size that was *chosen* is kept (owner request): the panel that comes back finds
      // the card where the customer left it, at that size and that price.
      setPreview(null)
    }, leaveGraceMs)
  }

  const dismiss = () => {
    if (grace.current !== null) {
      window.clearTimeout(grace.current)
      grace.current = null
    }
    setResting(false)
    setPreview(null)
    releaseFocus()
  }

  const alt = strings.catalogue.imageAlt
    .replace('{name}', tile.name)
    .replace('{brand}', tile.brand)

  /* The card is one link and this name stands in for its whole text (the caption mixes brand,
     name and price), so whatever the card says with its eyes has to be said here too —
     otherwise assistive tech never hears that nothing can be ordered. */
  const cardName = `${tile.brand} ${tile.name}`.trim()
  const accessibleName = inactive
    ? `${cardName}, ${strings.catalogue.outOfStockOption}`
    : cardName

  const pinned = preview ?? chosen
  const manyVolumes = tile.volumes.length > 1
  const value = pinned ? pinned.price : tile.fromPrice
  const money =
    inactive || value === undefined ? null : (
      <Price
        value={value}
        prefix={!pinned && manyVolumes ? strings.catalogue.fromPrice : undefined}
        className="text-accent"
      />
    )

  return (
    <div
      className="group relative flex"
      onPointerEnter={quickAdd ? show : undefined}
      onPointerLeave={quickAdd ? hide : undefined}
      onFocus={quickAdd ? show : undefined}
      onBlur={quickAdd ? hide : undefined}
      onKeyDown={(event) => {
        // A menu opened by keyboard needs the same way out every other menu has.
        if (quickAdd && event.key === 'Escape') dismiss()
      }}
    >
      <Link
        ref={card}
        to={`/products/${tile.id}`}
        aria-label={accessibleName}
        className={`flex flex-1 flex-col ${inactive ? 'text-muted' : 'text-ink'}`}
      >
        {/* The photograph carries the availability: a perfume that cannot be ordered says so on
            the picture it is sold by. The plate lies over the image, it is not part of it —
            `ProductImage` knows about loading and failure, not about stock — and it keeps its
            full colour while the picture behind it is dimmed. */}
        <div className="relative">
          <ProductImage
            ratio="square"
            src={tile.image}
            alt={alt}
            className={`transition-opacity ${inactive ? 'opacity-45' : 'group-hover:opacity-90'}`}
          />
          {inactive ? (
            <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)] rounded-sm border border-sand bg-ivory/90 px-2 py-1 text-center text-[11px] uppercase leading-snug tracking-[0.14em] text-muted">
              {strings.catalogue.inStockPlate}
            </span>
          ) : null}
        </div>

        {/* What the caption may take: in a grid, two reserved lines, so a short name does not
            lift its price out of the row's line. Where no row has to be aligned, the price
            follows the name at once. The name owns the first line, the brand the second —
            each of them one line of its own, so the two lines are the same two lines in every
            card of a row and the price under them lands on one height. The name is the serif,
            the brand Inter in upper case (owner request): two voices, one column, and the brand
            muted. */}
        <p
          className={`mt-2 font-serif text-lg leading-[1.2] ${
            reserveCaptionLines ? 'min-h-[2.4em]' : ''
          }`}
        >
          <span className="line-clamp-1">{tile.name}</span>
          {tile.brand ? (
            <span className="line-clamp-1 font-sans uppercase text-muted">{tile.brand}</span>
          ) : null}
        </p>

        {/* A resting tile shows the price of the cheapest volume the backend reports for it,
            with «от» in front when the perfume has several volumes and therefore several
            prices. A hovered or chosen size replaces that with one real price. Nothing is
            computed here: every number comes from the server. A perfume that cannot be bought
            gets no line at all — the plate on the photograph already says why. */}
        {money ? (
          <p className="flex items-baseline gap-2 pt-1 text-sm text-muted">{money}</p>
        ) : null}
      </Link>

      {seen && !inactive && quickAdd ? (
        // `pt-2` is the distance to the card, but inside the panel's own box: the cursor can
        // travel it without the panel deciding the card was left.
        <div
          ref={panel}
          // The panel fades in and out (owner request) — see `.fade-pop` in `src/index.css`.
          // `aria-hidden` and `pointer-events-none` follow `open` and not the animation: the
          // moment the card is let go the offer is over for a keyboard, a screen reader and a
          // click, whatever the last frames are still drawing.
          aria-hidden={!open}
          className={`fade-pop pointer-coarse:hidden absolute inset-x-0 top-full z-30 pt-2 ${
            open ? 'visible opacity-100' : 'invisible opacity-0 pointer-events-none'
          }`}
        >
          <div className="border border-sand bg-ivory p-3 shadow-soft">
            <TileQuickAdd
              tile={tile}
              onPreview={setPreview}
              chosen={chosen}
              onPick={setChosen}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
