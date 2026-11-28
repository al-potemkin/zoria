import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { strings } from '@/lib/strings'

type ImageRatio = 'portrait' | 'square'

type ProductImageProps = {
  /** A plain URL string from the API. The app never builds image URLs. */
  src?: string | null
  alt: string
  ratio?: ImageRatio
  className?: string
}

const ratios: Record<ImageRatio, string> = {
  portrait: 'aspect-3/4',
  square: 'aspect-square',
}

/**
 * The one image component (AGENTS.md §5). Space is reserved by the aspect ratio, so a
 * slow or broken photograph never shifts the layout. Three states: loading (skeleton),
 * loaded, and unavailable — no `src` at all, or the browser failed to load it.
 *
 * A photograph is fitted inside the frame, never cut to fill it (`object-contain`): the bottle
 * is the reason the customer is looking, and a square that ate its neck or its base would be
 * a worse square. What does not fit is answered by the cream ground of the frame.
 */
export function ProductImage({ src, alt, ratio = 'portrait', className = '' }: ProductImageProps) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const unavailable = !src || failed

  return (
    <div className={`relative overflow-hidden bg-cream ${ratios[ratio]} ${className}`}>
      {!loaded && !unavailable ? (
        <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-sand" />
      ) : null}

      {unavailable ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center text-muted">
          <ImageOff size={22} aria-hidden="true" />
          <span className="text-xs">{strings.catalogue.noImage}</span>
        </span>
      ) : null}

      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}
    </div>
  )
}
