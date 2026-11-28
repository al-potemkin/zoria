import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HomePage } from '@/features/home/HomePage'
import type { ProductPageDto } from '@/features/catalogue/filters'
import { apiRequest } from '@/lib/api'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, apiRequest: vi.fn() }
})

const api = vi.mocked(apiRequest)

const page = (count: number): ProductPageDto => ({
  content: Array.from({ length: count }, (_, index) => ({
    id: `p-${index}`,
    name: `Aroma ${index}`,
    brand: 'Maison Zoria',
    mainImage: '',
    minPrice: 1000 + index,
    volumes: [50],
    inStock: true,
  })),
  page: 0,
  size: 4,
  totalElements: count,
  totalPages: 1,
})

const renderHome = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<HomePage />, { wrapper })
}

beforeEach(() => {
  api.mockReset()
  api.mockResolvedValue(page(8))
})

describe('HomePage', () => {
  it('presents the brand and links to the catalogue', () => {
    renderHome()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings.brand.name)
    expect(screen.getByRole('link', { name: strings.home.toCatalogue })).toHaveAttribute(
      'href',
      '/catalogue',
    )
  })

  it('gives the way into the catalogue the primary button, not a plain sentence', () => {
    renderHome()

    // Navigation stays a link; only its skin is the main button of the page.
    const callToAction = screen.getByRole('link', { name: strings.home.toCatalogue })
    expect(callToAction.className).toContain('bg-accent')
    expect(callToAction.className).toContain('rounded-sm')
    expect(callToAction.className).not.toContain('underline')
  })

  it('shows the first four products of the default sort', async () => {
    renderHome()

    await waitFor(() => expect(screen.getByText('Aroma 0')).toBeInTheDocument())

    expect(screen.getAllByRole('link')).toHaveLength(5) // 1 to the catalogue + 4 tiles
    expect(screen.queryByText('Aroma 4')).not.toBeInTheDocument()
    // The same endpoint and the same default sort as the catalogue: nothing invented. And
    // availability is part of the ask, so a perfume nobody can order never reaches the first
    // screen a customer sees — the backend leaves it out, we do not hide it here.
    expect(api).toHaveBeenCalledWith(
      '/api/products',
      expect.objectContaining({
        query: expect.objectContaining({ page: 0, size: 4, inStock: true }),
      }),
    )
  })

  it('offers a home card nothing but the way to the perfume', async () => {
    renderHome()
    await waitFor(() => expect(screen.getByText('Aroma 0')).toBeInTheDocument())

    const card = screen.getByRole('link', { name: 'Maison Zoria Aroma 0' })
      .parentElement as HTMLElement
    fireEvent.pointerEnter(card)

    // No sizes, no cart button, and therefore no reading of the product behind the card:
    // the first screen is for looking, buying starts in the catalogue.
    expect(
      screen.queryByRole('button', { name: new RegExp(strings.product.volumeLabel) }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
    expect(
      api.mock.calls.filter(([path]) => String(path).startsWith('/api/products/')),
    ).toHaveLength(0)
    expect(card.querySelector('a')).toHaveAttribute('href', '/products/p-0')
  })

  it('puts a home price under the name instead of on a reserved line', async () => {
    renderHome()
    await waitFor(() => expect(screen.getByText('Aroma 0')).toBeInTheDocument())

    // The grid of the catalogue reserves two caption lines so the prices of a row share a
    // line; here nothing has to be aligned, so the caption takes the two lines it is given.
    expect(screen.getByText('Aroma 0').closest('p')?.className).not.toContain('min-h-')
  })

  it('says so when the catalogue has nothing yet', async () => {
    api.mockResolvedValue(page(0))
    renderHome()

    await waitFor(() => expect(screen.getByText(strings.home.noProducts)).toBeInTheDocument())
  })

  it('keeps the hero and offers a retry when the request fails', async () => {
    api.mockRejectedValue(toAppError(new TypeError('Failed to fetch')))
    renderHome()

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByText(strings.errors.network)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings.brand.name)
  })
})
