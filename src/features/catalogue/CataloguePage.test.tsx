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
    const groups = Array.from(panel.querySelectorAll('fieldset'))
    expect(reset.closest('fieldset')).toBeNull()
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

    fireEvent.change(within(panel).getByRole('spinbutton', { name: '5400' }), {
      target: { value: '7000' },
    })

    // No request per keystroke — the debounce has to expire first.
    expect(queryFor('/api/products').priceMax).toBeUndefined()

    await waitFor(() => expect(queryFor('/api/products').priceMax).toBe(7000), { timeout: 2000 })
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
})
