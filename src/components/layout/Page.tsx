import type { ReactNode } from 'react'

/**
 * Page container: one horizontal gutter, one measure, generous vertical whitespace.
 * A page adds its own rhythm on top (sections are not all spaced the same).
 *
 * `className` is for the rare page that wants to say something about the container itself —
 * today, `content-in` on the body that replaces a skeleton (see `src/index.css`).
 */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`mx-auto w-full max-w-page px-5 py-10 sm:px-8 md:py-14 lg:py-20 ${className ?? ''}`}
    >
      {children}
    </div>
  )
}
