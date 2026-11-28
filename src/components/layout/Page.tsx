import type { ReactNode } from 'react'

/**
 * Page container: one horizontal gutter, one measure, generous vertical whitespace.
 * A page adds its own rhythm on top (sections are not all spaced the same).
 */
export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-page px-5 py-10 sm:px-8 md:py-14 lg:py-20">{children}</div>
  )
}
