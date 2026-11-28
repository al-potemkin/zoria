import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CataloguePage } from '@/features/catalogue/CataloguePage'
import type { FacetsDto, ProductPageDto } from '@/features/catalogue/filters'
import { apiRequest } from '@/lib/api'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, apiRequest: vi.fn() }
})

const api = vi.mocked(apiRequest)

/** Shaped from the product snapshot: `FiltersResponse` and `ProductPageResponse`. */
const facets: FacetsDto = {
  brands: [
    { value: 'Maison Zoria', count: 12 },
    { value: 'Nez Noir', count: 0 },
  ],
  genders: [{ value: 'WOMEN', count: 9 }],
  scents: [{ value: 'WOODY', count: 4 }],
  volumes: [{ value: 50, count: 6 }],
  price: { min: 900, max: 5400 },
  inStockCount: 10,
}

const echarde = {
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  gender: 'WOMEN' as const,
  mainImage: 'https://cdn.example/1.jpg',
  minPrice: 3200,
  volumes: [30, 50],
  inStock: true,
}

const firstPage: ProductPageDto = {
  content: [echarde],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
}

const cendrePage: ProductPageDto = {
  content: [{ ...echarde, id: 'p-2', name: 'Cendre' }],
  page: 1,
  size: 20,
  totalElements: 25,
  totalPages: 2,
}

/** The backend reports the totals of the whole result set, not of one page. */
const twoPages: ProductPageDto = { ...firstPage, totalElements: 25, totalPages: 2 }

const emptyPage: ProductPageDto = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }

const queryFor = (path: string) => {
  const call = api.mock.calls.filter(([called]) => called === path).at(-1)
  return (call?.[1]?.query ?? {}) as Record<string, unknown>
}

const renderPage = (url = '/catalogue') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<CataloguePage />, { wrapper })
}

beforeEach(() => {
  api.mockReset()
  api.mockImplementation((path: string) =>
    Promise.resolve(path === '/api/products/filters' ? facets : firstPage),
  )
})

describe('CataloguePage', () => {
  it('asks the gateway for facets and the first page', async () => {
    renderPage()

    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0)

    await waitFor(() => expect(screen.getByText('Écharde')).toBeInTheDocument())

    expect(api).toHaveBeenCalledWith('/api/products/filters', expect.objectContaining({ query: expect.anything() }))
    expect(queryFor('/api/products')).toMatchObject({ page: 0, size: 20 })
  })

  it('keeps the current tiles on screen while the next page loads', async () => {
    api.mockImplementation((path: string, options?: { query?: Record<string, unknown> }) => {
      if (path === '/api/products/filters') return Promise.resolve(facets)
      return Promise.resolve(options?.query?.page === 1 ? cendrePage : twoPages)
    })

    renderPage()
    await waitFor(() => expect(screen.getByText('Écharde')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: strings.catalogue.nextPage }))

    expect(screen.getByText('Écharde')).toBeInTheDocument()
    await waitFor(() => expect(queryFor('/api/products')).toMatchObject({ page: 1 }))
    await waitFor(() => expect(screen.getByText('Cendre')).toBeInTheDocument())
  })

  it('renders backend facet counts and filters on click', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument())

    expect(within(panel).getByText('(12)')).toBeInTheDocument()
    // A value with zero matches stays visible and selectable so the list does not jump.
    expect(within(panel).getByRole('checkbox', { name: /Nez Noir/ })).toBeEnabled()

    fireEvent.click(within(panel).getByRole('checkbox', { name: /Maison Zoria/ }))

    await waitFor(() => expect(queryFor('/api/products')).toMatchObject({ brand: ['Maison Zoria'] }))
    expect(within(panel).getByRole('button', { name: strings.catalogue.reset })).toBeInTheDocument()
  })

  it('keeps the reset under the filter groups, always present and inert until something is chosen', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument())

    const reset = within(panel).getByRole('button', { name: strings.catalogue.reset })

    // Nothing is filtered yet, and the control is still there — it must not be a reward for
    // having found it. Inert, because `reset` also drops the chosen sort.
    expect(reset).toBeDisabled()

    // Below the groups: not inside one, and after the last of them in document order.
    const groups = Array.from(panel.querySelectorAll('details'))
    expect(reset.closest('details')).toBeNull()
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    expect((groups.at(-1) as HTMLElement).compareDocumentPosition(reset) & following).toBeTruthy()

    fireEvent.click(within(panel).getByRole('checkbox', { name: /Maison Zoria/ }))

    await waitFor(() => expect(reset).toBeEnabled())
  })

  it('filters by availability through its own drawn checkbox', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument())

    // The square is drawn by the app (`appearance-none`), so the test asks for the input
    // behind it: if the tick ever covers it, or the label stops wrapping it, this breaks.
    const availability = within(panel).getByRole('checkbox', {
      name: new RegExp(strings.catalogue.groups.inStock),
    })
    expect(availability).not.toBeChecked()
    // The backend's count, on the line of the control it belongs to.
    expect(within(panel).getByText('(10)')).toBeInTheDocument()

    fireEvent.click(availability)

    await waitFor(() => expect(queryFor('/api/products')).toMatchObject({ inStock: true }))
    expect(availability).toBeChecked()

    fireEvent.click(availability)

    await waitFor(() => expect(queryFor('/api/products').inStock).toBeUndefined())
    expect(availability).not.toBeChecked()
  })

  it('sends the sort the user chose', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument())

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'PRICE_DESC' } })

    await waitFor(() => expect(queryFor('/api/products')).toMatchObject({ sort: 'PRICE_DESC' }))
  })

  it('waits for a pause in the price input before asking the gateway', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument())

    fireEvent.change(
      within(panel).getByRole('textbox', { name: strings.catalogue.priceMaxLabel }),
      { target: { value: '5000' } },
    )

    // No request per keystroke — the debounce has to expire first.
    expect(queryFor('/api/products').priceMax).toBeUndefined()

    await waitFor(() => expect(queryFor('/api/products').priceMax).toBe(5000), { timeout: 2000 })
  })

  it('keeps a typed price inside the range the backend reported', async () => {
    const panel = await panelOf()
    const max = within(panel).getByRole('textbox', { name: strings.catalogue.priceMaxLabel })
    const min = within(panel).getByRole('textbox', { name: strings.catalogue.priceMinLabel })

    // Facets of this catalogue say prices run 900…5400, so nothing above it can be typed.
    fireEvent.change(max, { target: { value: '999999' } })
    expect(max).toHaveValue('5400')

    await waitFor(() => expect(queryFor('/api/products').priceMax).toBe(5400), { timeout: 2000 })

    // A value below the floor is allowed while it is being written, and the range takes it
    // over the moment the field is left: no search for a price this shop has never had.
    fireEvent.change(min, { target: { value: '10' } })
    expect(min).toHaveValue('10')

    fireEvent.blur(min)
    expect(min).toHaveValue('900')

    await waitFor(() => expect(queryFor('/api/products').priceMin).toBe(900), { timeout: 2000 })
  })

  it('shows the empty state and clears the filters on demand', async () => {
    api.mockImplementation((path: string, options?: { query?: Record<string, unknown> }) => {
      if (path === '/api/products/filters') return Promise.resolve(facets)
      return Promise.resolve(options?.query?.brand ? emptyPage : firstPage)
    })

    renderPage('/catalogue?brand=Maison%20Zoria')

    await waitFor(() => expect(screen.getByText(strings.catalogue.empty)).toBeInTheDocument())

    fireEvent.click(
      // The sidebar offers a reset too; click the one the empty state itself offers.
      within(screen.getByText(strings.catalogue.empty).parentElement ?? document.body).getByRole(
        'button',
        { name: strings.catalogue.reset },
      ),
    )

    await waitFor(() => expect(queryFor('/api/products').brand).toBeUndefined())
    await waitFor(() => expect(screen.getByText('Écharde')).toBeInTheDocument())
  })

  it('shows a friendly error with a retry instead of the backend text', async () => {
    api.mockRejectedValue(toAppError(new TypeError('Failed to fetch')))

    renderPage()

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByText(strings.errors.network)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: strings.common.retry }))

    await waitFor(() => expect(api.mock.calls.length).toBeGreaterThan(2))
  })

  /** Facets with `count` brands, to exercise how long one category list may get. */
  const facetsWithBrands = (count: number): FacetsDto => ({
    ...facets,
    brands: Array.from({ length: count }, (_, index) => ({
      value: `Бренд ${index + 1}`,
      count: 1,
    })),
  })

  const withFacets = (next: FacetsDto) =>
    api.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/products/filters' ? next : firstPage),
    )

  const panelOf = async (ready: RegExp = /Maison Zoria/) => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(within(panel).getByRole('checkbox', { name: ready })).toBeInTheDocument())
    return panel
  }

  it('keeps every option of a long category in the list instead of cutting it at ten', async () => {
    withFacets(facetsWithBrands(14))
    const panel = await panelOf(/^Бренд 1\s*\(/)

    const brands = within(panel).getByRole('group', { name: strings.catalogue.groups.brand })
    // The list is clipped to ten rows and scrolled inside — so nothing here may be dropped
    // from the DOM, or it would stop existing for a keyboard and a screen reader. (The clip
    // itself is measured in a browser: e2e/catalogue.spec.ts.)
    expect(within(brands).getAllByRole('checkbox')).toHaveLength(14)
  })

  it('folds a category without undoing the choice made inside it', async () => {
    const panel = await panelOf()

    const chosen = within(panel).getByRole('checkbox', { name: /Nez Noir/ })
    fireEvent.click(chosen)
    // The selection lives in the URL, so it arrives one tick later than the click.
    await waitFor(() => expect(chosen).toBeChecked())

    const brands = within(panel).getByRole('group', { name: strings.catalogue.groups.brand })
    const disclosure = brands.closest('details') as HTMLDetailsElement
    fireEvent.click(within(disclosure).getByText(strings.catalogue.groups.brand))

    expect(disclosure.open).toBe(false)
    // Folding must not undo the choice, and it does not repeat it either: what is filtering is
    // written once, as the tags above the results. (Both halves need a real browser to check
    // the header itself: e2e/catalogue.spec.ts.)
    expect(within(panel).getByRole('checkbox', { name: /Nez Noir/ })).toBeChecked()
  })

  it('searches the brand list without losing the brand already chosen', async () => {
    const panel = await panelOf()

    fireEvent.click(within(panel).getByRole('checkbox', { name: /Nez Noir/ }))
    fireEvent.change(
      within(panel).getByRole('searchbox', { name: strings.catalogue.searchBrand }),
      { target: { value: 'Maison' } },
    )

    expect(within(panel).getByRole('checkbox', { name: /Maison Zoria/ })).toBeInTheDocument()
    // A value the customer picked never disappears from under them mid-search.
    expect(within(panel).getByRole('checkbox', { name: /Nez Noir/ })).toBeChecked()
    // The search belongs to brands only.
    expect(within(panel).getByRole('checkbox', { name: /Древесные/ })).toBeInTheDocument()
  })

  it('keeps letters and exponents out of the price fields', async () => {
    const panel = await panelOf()
    const max = within(panel).getByRole('textbox', { name: strings.catalogue.priceMaxLabel })

    fireEvent.change(max, { target: { value: '43e0\u00a04' } })

    expect(max).toHaveValue('4304')
  })

  it('moves the price window on the scale the backend reported', async () => {
    const panel = await panelOf()
    const min = within(panel).getByRole('slider', { name: strings.catalogue.priceMinLabel })

    // The two ends of the handle track are the two prices this catalogue really has.
    expect(min).toHaveValue('900')
    expect(min).toHaveAttribute('max', '5400')

    fireEvent.change(min, { target: { value: '2000' } })

    await waitFor(() => expect(queryFor('/api/products').priceMin).toBe(2000), { timeout: 2000 })
  })

  it('draws no scale when the backend reports no prices to scale', async () => {
    withFacets({ ...facets, price: {} })
    const panel = await panelOf()

    expect(within(panel).queryAllByRole('slider')).toHaveLength(0)
    expect(within(panel).getByRole('textbox', { name: strings.catalogue.priceMinLabel })).toBeEnabled()
  })

  it('lists each chosen filter as a tag above the grid, and drops it from there', async () => {
    renderPage()
    const panel = screen.getByRole('complementary', { name: strings.catalogue.filters })
    await waitFor(() => expect(screen.getByText('Écharde')).toBeInTheDocument())

    // Nothing is chosen, so there is no row of tags to look at.
    expect(screen.queryByRole('group', { name: strings.catalogue.activeFilters })).toBeNull()

    fireEvent.click(within(panel).getByRole('checkbox', { name: /Maison Zoria/ }))
    fireEvent.click(within(panel).getByRole('checkbox', { name: new RegExp(strings.catalogue.groups.inStock) }))

    const tags = await screen.findByRole('group', { name: strings.catalogue.activeFilters })
    await waitFor(() =>
      expect(queryFor('/api/products')).toMatchObject({ brand: ['Maison Zoria'], inStock: true }),
    )
    expect(tags).toHaveTextContent('Maison Zoria')
    expect(tags).toHaveTextContent(strings.catalogue.groups.inStock)

    // The tags sit between the tools and the results they produced.
    const tile = screen.getByText('Écharde').closest('a') as HTMLElement
    expect(tags.compareDocumentPosition(tile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: `${strings.catalogue.removeFilter}: Maison Zoria` }),
    )

    await waitFor(() => expect(queryFor('/api/products').brand).toBeUndefined())
    expect(tags).not.toHaveTextContent('Maison Zoria')
    // The other filter is left alone.
    expect(queryFor('/api/products').inStock).toBe(true)
  })
})
