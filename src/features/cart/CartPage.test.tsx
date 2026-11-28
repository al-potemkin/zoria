import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CartPage } from '@/features/cart/CartPage'
import type { CartLine } from '@/features/cart/cart-store'
import { useCartStore } from '@/features/cart/cart-store'
import type { ProductDetailDto } from '@/features/product-details/api'
import { apiRequest } from '@/lib/api'
import { AppError } from '@/lib/errors'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, apiRequest: vi.fn() }
})

const api = vi.mocked(apiRequest)

const product = (overrides: ProductDetailDto = {}): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  variants: [{ sku: 'sku-50', volumeMl: 50, price: 3400, active: true, inStock: true }],
  ...overrides,
})

const stored = (overrides: Partial<CartLine> = {}): CartLine => ({
  sku: 'sku-50',
  productId: 'p-1',
  quantity: 1,
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/1.jpg',
  ...overrides,
})

function renderCart() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/cart']}>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<CartPage />, { wrapper })
}

const stepper = () => screen.getByRole('spinbutton', { name: strings.cart.quantity })

beforeEach(() => {
  api.mockReset()
  localStorage.clear()
  useCartStore.setState({ lines: [] })
})

describe('CartPage', () => {
  it('shows the cart from storage at once and the server price as soon as it arrives', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product())

    renderCart()

    // Before the answer: the stored price, and the total labelled an estimate.
    expect(screen.getByText(strings.cart.totalEstimate)).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText(strings.cart.priceChanged)).toBeInTheDocument())

    // The new price is what the line is totalled at, and the summary says so too; the stored
    // one is struck through under it. The line prints one number — its sum — not the price of
    // a single item as well.
    expect(screen.getByText(textIs(formatPrice(3400)), { selector: 'span.text-lg' })).toBeInTheDocument()
    expect(screen.getByText(textIs(formatPrice(3200)), { selector: 'span.line-through' })).toBeInTheDocument()
    expect(screen.getByText(strings.cart.total)).toBeInTheDocument()
    expect(screen.getByText(textIs(formatPrice(3400)), { selector: 'span.font-serif' })).toBeInTheDocument()
  })

  it('changes the line total when the stepper changes the quantity', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product())

    renderCart()
    await waitFor(() => expect(screen.getByText(strings.cart.total)).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: strings.cart.increase }))

    expect(stepper()).toHaveValue(2)
    expect(useCartStore.getState().lines[0]?.quantity).toBe(2)
    // The line total and the cart sum are the same number here; the row is what we check.
    expect(screen.getByText(textIs(formatPrice(6800)), { selector: 'span.text-lg' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: strings.cart.decrease }))

    expect(useCartStore.getState().lines[0]?.quantity).toBe(1)
    expect(screen.getByRole('button', { name: strings.cart.decrease })).toBeDisabled()
  })

  it('keeps a line the user types an out-of-range quantity for, clamping it', () => {
    useCartStore.setState({ lines: [stored({ quantity: 1 })] })
    api.mockResolvedValue(product())

    renderCart()

    fireEvent.change(stepper(), { target: { value: '5000' } })
    // The typed text stays on screen while the field is being edited; the store is clamped.
    expect(useCartStore.getState().lines[0]?.quantity).toBe(1000)

    fireEvent.blur(stepper())
    expect(stepper()).toHaveValue(1000)

    fireEvent.click(screen.getByRole('button', { name: strings.cart.increase }))
    expect(screen.getByRole('button', { name: strings.cart.increase })).toBeDisabled()
  })

  it('lets the user remove a line, and shows the empty state once the cart is empty', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product())

    renderCart()
    await waitFor(() => expect(screen.getByText(strings.cart.total)).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: strings.cart.removeNamed.replace('{name}', 'Écharde') }))

    expect(useCartStore.getState().lines).toEqual([])
    expect(screen.getByText(strings.cart.empty)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: strings.cart.toCatalogue })).toHaveAttribute('href', '/catalogue')
  })

  it('marks an unavailable line, keeps it, and excludes it from the sum', async () => {
    useCartStore.setState({ lines: [stored({ quantity: 2 })] })
    api.mockResolvedValue(
      product({
        variants: [{ sku: 'sku-50', volumeMl: 50, price: 3400, active: true, inStock: false }],
      }),
    )

    renderCart()
    await waitFor(() => expect(screen.getByText(new RegExp(strings.cart.reasons['out-of-stock']))).toBeInTheDocument())

    expect(useCartStore.getState().lines).toHaveLength(1)
    expect(screen.getByText(new RegExp(strings.cart.excludedFromTotal))).toBeInTheDocument()
    expect(screen.getByText(textIs(formatPrice(0)), { selector: 'span.font-serif' })).toBeInTheDocument()
  })

  it('blocks checkout while the cart holds a line that cannot be ordered', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockRejectedValue(new AppError({ status: 404, message: 'Запрошенное не найдено.' }))

    renderCart()
    await waitFor(() => expect(screen.getByText(new RegExp(strings.cart.reasons['not-found']))).toBeInTheDocument())

    expect(screen.getByText(strings.cart.checkoutBlocked)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: strings.cart.checkout })).toBeDisabled()
    expect(screen.queryByRole('link', { name: strings.cart.checkout })).not.toBeInTheDocument()
  })

  it('links to checkout when every line can be ordered', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product())

    renderCart()
    await waitFor(() => expect(screen.getByRole('link', { name: strings.cart.checkout })).toBeInTheDocument())

    expect(screen.getByRole('link', { name: strings.cart.checkout })).toHaveAttribute('href', '/checkout')
  })

  it('shows the empty cart without calling the gateway', () => {
    renderCart()

    expect(screen.getByText(strings.cart.empty)).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })
})
