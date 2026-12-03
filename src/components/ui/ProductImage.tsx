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
  /**
   * Called when the browser could not load `src`. The one caller that needs it is the product form's
   * preview, where a broken link must be **said in words** («a warning, not a block», requirements
   * "Product form") and not only drawn as an empty frame. Optional, because nobody else needs to know.
   */
  onError?: () => void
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
export function ProductImage({ src, alt, ratio = 'portrait', className = '', onError }: ProductImageProps) {
  /**
   * A failure is remembered **for the address that failed**, not as a boolean. The difference shows up
   * the moment `src` changes in place — the form's preview, where a person retypes the link — and the
   * old answer would then haunt every address after it: one mistyped URL and the frame stays empty for
   * good. A store of the failed URL says the truth and nothing else: this address did not load.
   */
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const failed = failedFor !== null && failedFor === src
  const loaded = loadedFor === src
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
          onLoad={() => setLoadedFor(src ?? null)}
          onError={() => {
            setFailedFor(src ?? null)
            onError?.()
          }}
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}
    </div>
  )
}
