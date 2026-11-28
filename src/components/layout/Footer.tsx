import { NavLink } from 'react-router'
import { strings } from '@/lib/strings'

export function Footer() {
  return (
    <footer className="mt-auto border-t border-sand">
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-serif text-xl tracking-[0.25em] text-ink">{strings.brand.name}</p>
          <p className="mt-1 text-sm text-muted">{strings.brand.tagline}</p>
          <p className="mt-3 text-xs text-muted">{strings.footer.rights}</p>
        </div>

        <nav aria-label={strings.nav.catalogue} className="flex flex-wrap gap-x-8 gap-y-2">
          <NavLink to="/catalogue" className="text-sm text-muted transition-colors hover:text-accent">
            {strings.nav.catalogue}
          </NavLink>
          <NavLink to="/cart" className="text-sm text-muted transition-colors hover:text-accent">
            {strings.nav.cart}
          </NavLink>
          <NavLink to="/account" className="text-sm text-muted transition-colors hover:text-accent">
            {strings.nav.account}
          </NavLink>
        </nav>
      </div>
    </footer>
  )
}
