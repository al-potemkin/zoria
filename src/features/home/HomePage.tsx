import { Link } from 'react-router'
import { Page } from '@/components/layout/Page'
import { ErrorState } from '@/components/ui/ErrorState'
import { buttonClass } from '@/components/ui/button-styles'
import { Skeleton } from '@/components/ui/Skeleton'
import { ProductTile } from '@/features/catalogue/ProductTile'
import { toTiles } from '@/features/catalogue/mappers'
import { useProductPage } from '@/features/catalogue/queries'
import { defaultFilters } from '@/features/catalogue/filters'
import { toAppError } from '@/lib/errors'
import { pageBackgrounds } from '@/lib/page-backgrounds'
import { strings } from '@/lib/strings'

/** How many of the first catalogue page are shown on the home page. */
const HOME_TILE_COUNT = 4

/**
 * The same defaults the catalogue opens with, availability included: a first impression is
 * not the place to advertise a perfume nobody can order, and `inStock` is the documented
 * catalogue filter, so the backend leaves those products out instead of us hiding them here.
 */
const HOME_FILTERS = { ...defaultFilters, inStock: true }

/**
 * Brand presentation plus a block of products taken from the first page of the catalogue
 * (no invented "featured" flag): the same endpoint, the same default sort, only fewer
 * items asked for.
 */
export function HomePage() {
  const products = useProductPage(HOME_FILTERS, HOME_TILE_COUNT)
  const tiles = toTiles(products.data?.content).slice(0, HOME_TILE_COUNT)
  const showError = products.error ? toAppError(products.error) : null

  return (
    <Page
      // The one page that keeps the wide vertical padding (owner request: every other page
      // starts higher). `Page` carries `py-10` alone.
      className="md:py-14 lg:py-20"
      background={pageBackgrounds.home}
    >
      <section className="max-w-3xl">
        <p className="text-xs uppercase tracking-[0.3em] text-muted">{strings.home.heroKicker}</p>

        <h1 className="mt-3 text-5xl">
          {strings.brand.name}
          <span className="mt-2 block text-3xl italic text-muted sm:text-4xl">
            {strings.brand.tagline}
          </span>
        </h1>

        <p className="mt-4 text-muted">{strings.home.heroText}</p>

        {/* The one call to action on the page gets the primary button treatment; a bare
            underlined link read as another sentence rather than as the next step. */}
        <Link to="/catalogue" className={buttonClass('primary', 'mt-6 px-8')}>
          {strings.home.toCatalogue}
        </Link>
      </section>

      <section className="mt-12 md:mt-16" aria-labelledby="home-products">
        <h2 id="home-products" className="text-2xl">
          {strings.home.productsTitle}
        </h2>

        {showError ? (
          <ErrorState message={showError.message} traceId={showError.traceId} onRetry={() => void products.refetch()} />
        ) : products.isPending ? (
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: HOME_TILE_COUNT }, (_, index) => (
              <div key={index} className="flex flex-col gap-3">
                <Skeleton className="aspect-3/4 w-full" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">
            {tiles.length === 0 ? (
              <p className="col-span-full text-sm text-muted">{strings.home.noProducts}</p>
            ) : (
              /* Here a card is only a way to the perfume: no sizes, no cart button, and the
                 price sits right under the name rather than on a reserved line. */
              tiles.map((tile) => (
                <ProductTile key={tile.id} tile={tile} quickAdd={false} reserveCaptionLines={false} />
              ))
            )}
          </div>
        )}
      </section>
    </Page>
  )
}
