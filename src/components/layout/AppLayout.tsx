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

      {/* `flex flex-col` as well as `flex-1` (owner request, 2026-12-04: the pager of a short
          management table floated in the middle of the screen while the footer sat at the bottom of
          it, with a third of a page of nothing between them). `flex-1` alone makes this box tall
          enough — measured 796 px of content box in a 900 px viewport — but a **block** box hands
          that height to nothing: a child's `flex-grow` has no flex container to grow inside, and
          its `height: 100%` has no definite parent to resolve against (measured: the page stayed
          353 px and the pager 483 px above the footer). As a column box it does, and a page that
          asks to grow (`Page` with `className="flex grow flex-col"`, which all three management
          panels pass) can reach the bottom of the screen — which is where a «Далее» button belongs
          when there are more rows but no room for them.

          For every page that does not ask, nothing changes: it arrives as a single flex item with
          `flex: 0 1 auto` and stretches across the width exactly as a block did.

          `flex-1` gives this box `flex-basis: 0`, so its height would be free to collapse into the
          content it holds if it were also allowed to shrink below it. It is not: no `min-h-0` here, so
          the flex default `min-height: auto` keeps the box at least as tall as its page, and the
          footer stays after the page instead of in the middle of it. */}
      <main id="main" key={pathname} className="page-in flex flex-1 flex-col">
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}
