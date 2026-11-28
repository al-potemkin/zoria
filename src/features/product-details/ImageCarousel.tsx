import { useState, type KeyboardEvent, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ProductImage } from '@/components/ui/ProductImage'
import { strings } from '@/lib/strings'

type ImageCarouselProps = {
  images: string[]
  /** Same alt text for every photograph of one product (requirements §3). */
  alt: string
}

const swipeThresholdPx = 40

/**
 * Product photographs (F4): `mainImage` first, then the gallery, each shown one at a time
 * with thumbnails below. Three ways to move — arrows, thumbnails, and keyboard `←`/`→` —
 * because the strip is a control, not a decoration. A swipe does the same on touch.
 */
export function ImageCarousel({ images, alt }: ImageCarouselProps) {
  const [index, setIndex] = useState(0)
  const [touchStartX, setTouchStartX] = useState<number | null>(null)

  const total = images.length
  const current = total === 0 ? 0 : Math.min(index, total - 1)
  const hasMany = total > 1

  function step(by: number) {
    if (total === 0) return
    setIndex((current + by + total) % total)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      step(1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      step(-1)
    }
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchStartX === null) return
    const distance = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX
    setTouchStartX(null)
    if (Math.abs(distance) > swipeThresholdPx) step(distance < 0 ? 1 : -1)
  }

  // Square on every surface: the same photograph has the same crop in the catalogue and on
  // the product page, so a tile never promises a different picture than the page behind it.
  if (total === 0) return <ProductImage src={null} alt={alt} ratio="square" />

  return (
    <div
      className="flex flex-col gap-3"
      role="group"
      aria-label={strings.product.photos}
      onKeyDown={onKeyDown}
    >
      <div
        className="relative"
        onTouchStart={(event) => setTouchStartX(event.touches[0]?.clientX ?? null)}
        onTouchEnd={onTouchEnd}
      >
        <ProductImage src={images[current]} alt={alt} ratio="square" />

        {hasMany ? (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={strings.product.prevPhoto}
              className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-sm bg-ivory/90 text-ink transition-colors hover:bg-cream"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={strings.product.nextPhoto}
              className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-sm bg-ivory/90 text-ink transition-colors hover:bg-cream"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
            <span
              className="absolute right-2 top-2 bg-ivory/90 px-2 py-1 text-[11px] text-muted"
              aria-live="polite"
            >
              {strings.product.photoCount
                .replace('{current}', String(current + 1))
                .replace('{total}', String(total))}
            </span>
          </>
        ) : null}
      </div>

      {hasMany ? (
        <ul className="flex flex-wrap gap-2" aria-label={strings.product.photos}>
          {images.map((image, position) => (
            <li key={image}>
              <button
                type="button"
                onClick={() => setIndex(position)}
                aria-label={strings.product.selectPhoto.replace('{index}', String(position + 1))}
                aria-current={position === current ? 'true' : undefined}
                className={`block w-16 overflow-hidden rounded-sm border transition-colors sm:w-20 ${
                  position === current ? 'border-accent' : 'border-transparent hover:border-sand'
                }`}
              >
                <ProductImage src={image} alt="" ratio="square" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
