import { useEffect, useRef, useState } from 'react'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { Page } from '@/components/layout/Page'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { FilterPanel } from '@/features/catalogue/FilterPanel'
import { scrollbarSkin } from '@/features/catalogue/filter-styles'
import { ActiveFilters } from '@/features/catalogue/ActiveFilters'
import { ProductTile } from '@/features/catalogue/ProductTile'
import { toTiles } from '@/features/catalogue/mappers'
import { useFacets, useProductPage } from '@/features/catalogue/queries'
import { activeSort, PAGE_SIZE, type ProductSort } from '@/features/catalogue/filters'
import { useCatalogueFilters } from '@/features/catalogue/useCatalogueFilters'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

const SORT_VALUES: ProductSort[] = ['NEWEST', 'PRICE_ASC', 'PRICE_DESC', 'NAME']

/** Catalogue: filters (drawer on mobile), sort, grid, pagination — all in the URL. */
export function CataloguePage() {
  const { filters, update, toggle, reset, hasFilters } = useCatalogueFilters()
  const products = useProductPage(filters)
  const facets = useFacets(filters)

  const tiles = toTiles(products.data?.content)
  const totalPages = products.data?.totalPages ?? 0
  const showError = products.error ? toAppError(products.error) : null

  return (
    <Page>
      {/* One hairline does both jobs: it closes the page title and opens the row of tools, so
          the line under «Каталог» is the same line the sort control sits under. */}
      <h1 className="border-b border-sand pb-2 text-3xl">{strings.catalogue.title}</h1>

      <div className="mt-3 lg:grid lg:grid-cols-[15rem_1fr] lg:gap-12">
        {/*
          The filter column has no scrollbar of its own and does not stick: a sticky column
          taller than the viewport would keep its last controls out of reach forever. It
          travels with the page, and the only scrolling inside a filter is a long list of
          brands, scents or volumes.
        */}
        <aside aria-label={strings.catalogue.filters} className="hidden lg:block">
          <FilterPanel
            filters={filters}
            facets={facets.data}
            isLoading={facets.isPending}
            hasFilters={hasFilters}
            onToggle={toggle}
            onChange={update}
            onReset={reset}
          />
        </aside>

        <div className="min-w-0">
          {/* One row holds everything that decides what the grid shows: the filter button (the
              left edge on phones), the filters already chosen — removable where the results
              they produced are (owner request) — and the sort, always at the right edge (it is
              hidden on lg, so `ml-auto` keeps the sort aligned then too). The chosen filters
              take what is left and wrap inside it; on a phone there is not room for all three,
              so the tags and the sort go to a second line together and the button keeps the
              first to itself. They are above the empty state as much as above the grid: when
              nothing matches, this is where the customer sees what to drop.

              `items-start`, and not `items-end`, is what keeps the sort still (owner request):
              the row grows only downwards, so a second line of tags extends under the controls
              instead of dragging the sort down with the row's bottom edge.

              `min-h-11` is what the **first** line of tags costs nothing (owner request): the
              sort alone is 36 px + its `mt-1`, so before the change the first chosen filter
              grew the row by 4 px and the whole grid slid down; from the second line up the grid
              is meant to move, and it does. The row keeps one control height even with no filter
              chosen, which is also the height it had with one. */}
          <div className="flex min-h-11 flex-wrap items-start gap-3">
            <FilterDialog
              filters={filters}
              facets={facets.data}
              isLoading={facets.isPending}
              hasFilters={hasFilters}
              onToggle={toggle}
              onChange={update}
              onReset={reset}
            />
            <ActiveFilters filters={filters} onToggle={toggle} onChange={update} />
            <SortSelect sort={activeSort(filters)} onChange={(sort) => update({ sort })} />
          </div>

          {showError ? (
            <div className="mt-8">
              {/* `topRule={false}`: the hairline under the page title already opens this
                  section, so the error block must not add a second, shorter one. */}
              <ErrorState
                topRule={false}
                message={showError.message}
                traceId={showError.traceId}
                onRetry={() => void products.refetch()}
              />
            </div>
          ) : products.isPending ? (
            <TileSkeleton />
          ) : tiles.length === 0 ? (
            <div className="mt-10 flex flex-col items-start gap-4">
              <p className="font-serif text-2xl">{strings.catalogue.empty}</p>
              <p className="text-sm text-muted">{strings.catalogue.emptyHint}</p>
              {hasFilters ? (
                <Button variant="secondary" onClick={reset}>
                  {strings.catalogue.reset}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              {/* `.content-in`: the tiles fade in when they replace the skeleton — and not when a
                  filter changes, because TanStack keeps this node in the DOM while it refetches
                  (a grid that blinked on every tick would be worse than no animation at all). */}
              <div className="content-in mt-4 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 xl:grid-cols-4">
                {tiles.map((tile) => (
                  <ProductTile key={tile.id} tile={tile} />
                ))}
              </div>

              {totalPages > 1 ? (
                <Pagination
                  page={filters.page}
                  totalPages={totalPages}
                  isFetching={products.isFetching}
                  onChange={(page) => update({ page })}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </Page>
  )
}

/**
 * Sort is a borderless inline control: the chosen value is the only text, the chevron says
 * it is a menu. «Сортировка» stays as the accessible name so the control is still
 * announceable without the visible word. 36 px on a pointer, 44 px on touch.
 *
 * The control paints no box at all — no border, no fill, not even when it is active. Hover
 * and the open state are carried by the colour of the text and the chevron alone, and
 * `open:text-accent` is driven by the picker being shown rather than by the pointer, so the
 * style changes once, when the menu closes, and not as soon as the cursor leaves the text.
 *
 * The chevron flips with the picker: `peer-open:rotate-180` is driven by `:open`, so it turns
 * when the menu opens and back when it closes, whichever way the menu was closed — choice,
 * Escape or a click outside. The turn is `duration-250 ease-in-out`, both deliberate: the
 * token easing (`--default-transition-timing-function`) is a strong ease-out that reaches 50 %
 * of the rotation in ~75 ms, which reads as a snap, so this transition opts out of it. The
 * colour of the icon travels on the same curve. Under `prefers-reduced-motion` the transform is
 * not animated at all, only switched.
 *
 * No `focus:outline-*` utilities here on purpose: the select keeps focus after a choice, so a
 * `:focus` ring would sit on the closed control as a fake "selected" state. The app-wide
 * `:focus-visible` ring in `src/index.css` still marks it for the keyboard, and stays hidden
 * for the mouse.
 *
 * The list drops below the control and never sits on top of it — that is the browser's own
 * placement, so nothing is styled here: an option the customer has to read is not helped by a
 * menu that hides the words it is choosing between. The option rows themselves are painted in
 * `src/index.css` (`.sort-control`).
 */
function SortSelect({ sort, onChange }: { sort: ProductSort; onChange: (sort: ProductSort) => void }) {
  return (
    // `mt-1` is the 4 px the sort control (36 px) lacks against the filter button (44 px): the
    // row pins both to its top, and this puts the two of them on one centre line.
    <div className="relative mt-1 ml-auto shrink-0">
      <select
        aria-label={strings.catalogue.sortBy}
        value={sort}
        onChange={(event) => onChange(event.target.value as ProductSort)}
        className="peer sort-control min-h-9 cursor-pointer bg-transparent py-1 pl-3 pr-8 text-sm text-ink transition-colors hover:text-accent open:text-accent motion-reduce:transition-none pointer-coarse:min-h-11"
      >
        {SORT_VALUES.map((value) => (
          <option key={value} value={value}>
            {strings.catalogue.sort[value]}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-muted transition duration-250 ease-in-out peer-hover:text-accent peer-open:text-accent peer-open:rotate-180 motion-reduce:transition-none"
      />
    </div>
  )
}

/**
 * Mobile filters live in a native `<dialog>`: `showModal()` gives a focus trap, Escape
 * closes it and the background becomes inert — all without adding a component library.
 */
function FilterDialog(props: React.ComponentProps<typeof FilterPanel>) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <>
      <Button
        variant="secondary"
        className="shrink-0 lg:hidden"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        {strings.catalogue.filters}
      </Button>

      <dialog
        ref={ref}
        aria-label={strings.catalogue.filters}
        onClose={() => setOpen(false)}
        className="fixed inset-0 z-30 m-0 h-full w-full max-h-full max-w-full bg-ivory p-0 backdrop:bg-ink/40"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-sand px-5 py-3">
            <span className="font-serif text-xl">{strings.catalogue.filters}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={strings.catalogue.closeFilters}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-ink"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          {/* The sheet body is the phone's filter column, so it wears the same scrollbar. */}
          <div className={`flex-1 overflow-y-auto px-5 pb-24 ${scrollbarSkin}`}>
            <FilterPanel {...props} />
          </div>
        </div>
      </dialog>
    </>
  )
}

function TileSkeleton() {
  return (
    <div
      className="mt-4 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-live="polite"
    >
      {Array.from({ length: PAGE_SIZE }, (_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  )
}

function Pagination({
  page,
  totalPages,
  isFetching,
  onChange,
}: {
  page: number
  totalPages: number
  isFetching: boolean
  onChange: (page: number) => void
}) {
  const label = strings.catalogue.page
    .replace('{current}', String(page))
    .replace('{total}', String(totalPages))

  return (
    <nav aria-label={strings.catalogue.pagination} className="mt-12 flex items-center justify-between gap-4 border-t border-sand pt-6">
      <Button
        variant="secondary"
        disabled={page <= 1 || isFetching}
        onClick={() => onChange(page - 1)}
      >
        {strings.catalogue.prevPage}
      </Button>

      <span aria-live="polite" className="text-sm text-muted">
        {label}
      </span>

      <Button
        variant="secondary"
        disabled={page >= totalPages || isFetching}
        onClick={() => onChange(page + 1)}
      >
        {strings.catalogue.nextPage}
      </Button>
    </nav>
  )
}
