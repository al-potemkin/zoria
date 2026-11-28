import { strings } from '@/lib/strings'

/**
 * The header already carries the brand, the navigation and the tagline, so repeating them
 * at the bottom of every page is noise. The footer is one quiet centred line: brand, year.
 */
export function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto border-t border-sand">
      {/* One line of its own, so the band stays as short as that line. */}
      <p className="mx-auto flex w-full max-w-page items-center justify-center px-5 py-5 text-[11px] uppercase tracking-[0.2em] text-muted sm:px-8">
        <span>{strings.brand.name}</span>
        {/* A real space either side of the dot: `gap` is visual only, and text selection and
            screen readers need characters. The dot itself says nothing, so it is hidden. */}
        <span aria-hidden="true">{' · '}</span>
        <span>{year}</span>
      </p>
    </footer>
  )
}
