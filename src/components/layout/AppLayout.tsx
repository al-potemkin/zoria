import { Outlet, useLocation } from 'react-router'
import { Footer } from '@/components/layout/Footer'
import { Header } from '@/components/layout/Header'
import { strings } from '@/lib/strings'

/**
 * The shell. `<main>` is keyed by the **pathname**, which is what makes a navigation look like
 * one thing rather than a swap: React re-creates the element, and `.page-in` in `src/index.css`
 * fades the new page in (owner request).
 *
 * Only the pathname, deliberately. The catalogue keeps its filters in the query string, and a
 * page re-created on `?brand=…` would lose the customer's scroll position and read as a
 * reload; so filtering does not animate, and moving between pages does. A route whose component
 * is reused with new params (`/products/p-1` → `/products/p-2`) would otherwise not animate at
 * all, because React keeps the same instance — the key is also what fixes that.
 *
 * The way out is not animated. Doing it properly means holding the previous page mounted for
 * the length of the fade, which means two copies of a form, two copies of a cart and two sets
 * of queries alive at once; for 200 ms of polish that is the wrong trade. What the customer
 * sees is the new page arriving, not the old one leaving.
 */
export function AppLayout() {
  const { pathname } = useLocation()

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-30 focus:rounded-sm focus:bg-cream focus:px-4 focus:py-2 focus:text-sm focus:text-ink"
      >
        {strings.nav.skipToContent}
      </a>

      <Header />

      <main id="main" key={pathname} className="page-in flex-1">
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}
