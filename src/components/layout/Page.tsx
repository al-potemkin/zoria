import type { ReactNode } from 'react'

/**
 * Page container: one horizontal gutter, one measure, generous whitespace.
 * `py-10` at every width — the owner asked for the content to start higher, so the old
 * `md:py-14 lg:py-20` grew into the homepage only, which passes it back through `className`.
 * A page adds its own rhythm on top (sections are not all spaced the same).
 *
 * `className` is for the rare page that wants to say something about the container itself —
 * today, `content-in` on the body that replaces a skeleton (see `src/index.css`).
 *
 * `background` is a decorative image behind this page's content (test build only — see
 * `src/lib/page-backgrounds.ts`). It is `aria-hidden`, so it is invisible to a screen reader
 * exactly as it is to the layout, and it is `fixed` rather than `absolute`: a page background
 * should cover the viewport instead of becoming a framed rectangle inside the content column,
 * and this way it cannot cause horizontal overflow or move anything. It leaves with the route,
 * because the page that declares it unmounts.
 */
export function Page({
  children,
  className,
  background,
}: {
  children: ReactNode
  className?: string
  background?: string
}) {
  return (
    <div
      className={`mx-auto w-full max-w-page px-5 py-10 sm:px-8 ${className ?? ''}`}
    >
      {background ? (
        <div
          aria-hidden="true"
          data-testid="page-background"
          className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center"
          style={{ backgroundImage: `url(${background})` }}
        />
      ) : null}
      {children}
    </div>
  )
}
