import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Menu, User, X } from 'lucide-react'
import { CartCount } from '@/features/cart/CartCount'
import { ManageTabs } from '@/features/admin/ManageTabs'
import { useAuth } from '@/lib/auth/context'
import { buttonClass } from '@/components/ui/button-styles'
import { strings } from '@/lib/strings'

/**
 * Header: wordmark, catalogue, cart (with the live item count), account or sign-in. Below
 * `md` the links collapse into a menu button; the panel is an inline disclosure (not a
 * dialog), so keyboard and Esc work without a focus trap.
 *
 * `px-2` on the links matches the `bare` padding of the sign-in buttons, so the nav row's
 * `gap` is the only thing that separates the actions — links and buttons then sit the same
 * distance from one another, and a short word keeps a 44 px touch target.
 *
 * No `gap` inside a link: the cart counter belongs to the word, and eight extra pixels make it
 * read as a separate object. An icon that needs air from its own word brings its own margin.
 */
const linkClass = ({ isActive }: { isActive: boolean }): string =>
  `inline-flex min-h-11 items-center border-b-2 border-transparent px-2 text-sm transition-colors hover:text-accent ${
    isActive ? 'border-accent text-ink' : 'text-muted'
  }`

/**
 * Signed in: the cabinet and a way out. Signed out: «Войти» / «Регистрация» — the buttons
 * start Keycloak's own pages (the app has no login form) and bring the customer back to the
 * page they were on. A sign-in that cannot start is reported by `AuthProvider`.
 */
function AccountActions() {
  const { user, signIn, signUp, signOut } = useAuth()

  if (user) {
    return (
      <>
        <NavLink to="/account" className={linkClass}>
          <User size={16} className="mr-2" aria-hidden="true" />
          {strings.nav.account}
        </NavLink>
        <button type="button" className={buttonClass('bare')} onClick={() => signOut()}>
          {strings.auth.signOut}
        </button>
      </>
    )
  }

  return (
    <>
      <button type="button" className={buttonClass('bare')} onClick={() => signIn()}>
        {strings.auth.signIn}
      </button>
      <button type="button" className={buttonClass('bare')} onClick={() => signUp()}>
        {strings.auth.signUp}
      </button>
    </>
  )
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  // On a management panel the switcher between the three panels is a row of this burger and not a
  // line under the page title (owner request, 2026-12-04: «на страницах Orders, Warehouse, Products
  // переключатель «Товары»/«Остатки»/«Заказы» спрячь в бургер-меню»). One place for a way to leave
  // a page, and the burger is the only one a phone has; from `md` up the same links sit beside the
  // title instead (`PanelHeader`). What a person may open and which panel they stand on is
  // `ManageTabs`' answer, so the header asks nothing of its own.

  // Escape closes the mobile menu (the only thing an effect is needed for here).
  useEffect(() => {
    if (!menuOpen) return

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <header className="sticky top-0 z-20 border-b border-sand bg-ivory">
      {/* The bar spans the viewport and so does its content: the brand at the far left and
          the actions at the far right are what make the header read as one long line. The
          pages below keep their own narrower measure. */}
      <div className="flex w-full items-center justify-between gap-4 px-5 sm:px-8">
        <NavLink
          to="/"
          className="flex min-h-11 items-center font-serif text-2xl tracking-[0.25em] text-ink hover:text-ink"
        >
          {strings.brand.name}
        </NavLink>

        <nav aria-label={strings.nav.primaryNav} className="hidden items-center gap-6 md:flex lg:gap-8">
          <NavLink to="/catalogue" className={linkClass}>
            {strings.nav.catalogue}
          </NavLink>
          <NavLink to="/cart" className={linkClass}>
            {strings.nav.cart}
            <CartCount />
          </NavLink>
          <AccountActions />
        </nav>

        <button
          type="button"
          className="-mr-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-ink md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? strings.nav.closeMenu : strings.nav.openMenu}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>

      {/*
       * Height is animated with grid-template-rows, never with width/height properties.
       * The closed panel keeps its links in the DOM for the transition, so `inert` is what
       * makes them unreachable by keyboard and screen readers until the menu is open.
       */}
      <div
        id="mobile-menu"
        inert={!menuOpen}
        className={`grid overflow-hidden border-t border-sand transition-[grid-template-rows] md:hidden ${
          menuOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] border-t-transparent'
        }`}
      >
        {/* The menu closes on the link click — that is the user action that navigates. */}
        <nav aria-label={strings.nav.mobileNav} className="min-h-0" onClick={() => setMenuOpen(false)}>
          <div className="flex flex-col gap-4 px-5 pb-5">
            <NavLink to="/catalogue" className={linkClass}>
              {strings.nav.catalogue}
            </NavLink>
            <NavLink to="/cart" className={linkClass}>
              {strings.nav.cart}
              <CartCount />
            </NavLink>
            <AccountActions />
            {pathname.startsWith('/account/manage/') ? <ManageTabs variant="block" /> : null}
          </div>
        </nav>
      </div>
    </header>
  )
}
