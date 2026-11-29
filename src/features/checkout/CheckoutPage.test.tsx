import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CheckoutPage } from '@/features/checkout/CheckoutPage'
import type { CartLine } from '@/features/cart/cart-store'
import { useCartStore } from '@/features/cart/cart-store'
import type { ProductDetailDto } from '@/features/product-details/api'
import { apiRequest, type ApiRequestOptions } from '@/lib/api'
import { AppError } from '@/lib/errors'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, apiRequest: vi.fn() }
})

const api = vi.mocked(apiRequest)

const stored = (overrides: Partial<CartLine> = {}): CartLine => ({
  sku: 'sku-50',
  productId: 'p-1',
  quantity: 2,
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/1.jpg',
  ...overrides,
})

const product = (price: number): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  variants: [{ sku: 'sku-50', volumeMl: 50, price, active: true, inStock: true }],
})

const cabinet = {
  profile: { firstName: 'Оля', lastName: 'Петренко', email: 'olia@example.com', phone: '+380501234567' },
  address: { city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '', isEmpty: false },
}

const created = {
  id: 'o-42',
  status: 'AWAITING_PAYMENT',
  total: 6400,
  delivery: {
    recipientName: 'Оля Петренко',
    recipientPhone: '+380501234567',
    city: 'Київ',
    address: 'Хрещатик, 22, кв. 5',
  },
}

/** What the gateway saw, in the order it saw it. */
type Call = { path: string; options: ApiRequestOptions }
let calls: Call[]

function gateway(handlers: Record<string, unknown>) {
  calls = []
  api.mockImplementation(async (path: string, options: ApiRequestOptions = {}) => {
    calls.push({ path, options })

    const method = options.method ?? 'GET'
    const key = `${method} ${path}`
    if (key in handlers) {
      const handler = handlers[key]
      const value = typeof handler === 'function' ? (handler as () => unknown)() : handler
      if (value instanceof Error) throw value
      return value
    }
    if (path.startsWith('/api/products/')) return product(3200)
    throw new Error(`unexpected request: ${key}`)
  })
}

const orderCalls = (): Call[] => calls.filter((call) => call.path === '/api/order')
const productCalls = (): number => calls.filter((call) => call.path.startsWith('/api/products/')).length

const nameField = () => screen.getByLabelText(strings.checkout.fields.recipientName)
const cityField = () => screen.getByLabelText(strings.checkout.fields.city)
const submitButton = () => screen.getByRole('button', { name: strings.checkout.submit })

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={children} />
          <Route path="/orders/:id" element={<p>{strings.order.title}</p>} />
          <Route path="/cart" element={<p>{strings.cart.title}</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
  return render(<CheckoutPage />, { wrapper })
}

/** Fill the form when it is not prefilled and move to the confirmation step. */
async function toConfirmStep(user: ReturnType<typeof userEvent.setup>, values?: Record<string, string>) {
  const labels = [
    strings.checkout.fields.recipientName,
    strings.checkout.fields.recipientPhone,
    strings.checkout.fields.city,
    strings.checkout.fields.address,
  ]
  for (const label of labels) {
    const field = screen.getByLabelText(label)
    const value = values?.[label]
    if (value === undefined) continue
    await user.clear(field)
    await user.type(field, value)
  }

  fireEvent.click(screen.getByRole('button', { name: strings.checkout.toConfirm }))
  await waitFor(() => expect(submitButton()).toBeInTheDocument())
}

beforeEach(() => {
  api.mockReset()
  localStorage.clear()
  useCartStore.setState({ lines: [stored()] })
})

describe('CheckoutPage', () => {
  it('shows the composition and the four contract fields, and nothing about payment', async () => {
    gateway({ 'GET /api/users/me': cabinet })
    renderPage()

    expect(await screen.findByText('Écharde')).toBeInTheDocument()
    expect(screen.getByText(strings.checkout.deliveryTitle)).toBeInTheDocument()
    for (const label of Object.values(strings.checkout.fields)) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    // The button is «Оформить заказ», never a payment word (AGENTS.md §7).
    expect(screen.queryByText(/оплат/i)).not.toBeInTheDocument()
    expect(document.querySelector('input[name="card"], input[inputmode="numeric"]')).toBeNull()
  })

  it('is honest about an empty cart instead of showing a form', async () => {
    useCartStore.setState({ lines: [] })
    gateway({ 'GET /api/users/me': cabinet })
    renderPage()

    expect(await screen.findByText(strings.cart.empty)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('prefills name, phone and address from the profile', async () => {
    gateway({ 'GET /api/users/me': cabinet })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    expect(screen.getByLabelText(strings.checkout.fields.recipientPhone)).toHaveValue('+380501234567')
    expect(cityField()).toHaveValue('Київ')
    expect(screen.getByLabelText(strings.checkout.fields.address)).toHaveValue('Хрещатик, 22')
  })

  it('lets the user type everything when the profile cannot be read', async () => {
    gateway({ 'GET /api/users/me': new AppError({ status: 500, message: strings.errors.status[500] }) })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue(''))
    expect(screen.getByText(strings.checkout.prefillHint)).toBeInTheDocument()
  })

  it('refuses to continue on an empty phone and sends nothing', async () => {
    const user = userEvent.setup()
    gateway({ 'GET /api/users/me': cabinet })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await user.clear(screen.getByLabelText(strings.checkout.fields.recipientPhone))
    fireEvent.click(screen.getByRole('button', { name: strings.checkout.toConfirm }))

    expect(await screen.findByText(strings.checkout.errors.required)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('refuses a phone the order contract would reject, before asking the gateway', async () => {
    const user = userEvent.setup()
    gateway({ 'GET /api/users/me': cabinet })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    const phone = screen.getByLabelText(strings.checkout.fields.recipientPhone)
    await user.clear(phone)
    await user.type(phone, '+3805012')
    await user.tab()

    expect(await screen.findByText(strings.checkout.errors.phone)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: strings.checkout.toConfirm }))
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('shows what the phone used to be when the stored profile value is not a valid order phone', async () => {
    gateway({ 'GET /api/users/me': { ...cabinet, profile: { ...cabinet.profile, phone: '+38050123' } } })
    renderPage()

    // Left empty rather than prefilled with a number that is certain to fail the request.
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    expect(screen.getByLabelText(strings.checkout.fields.recipientPhone)).toHaveValue('')
    expect(screen.getByText(strings.checkout.hints.recipientPhone)).toBeInTheDocument()
  })

  it('refreshes the lines before showing the confirmation and prices the order at the new value', async () => {
    const user = userEvent.setup()
    let seen = 0
    gateway({
      'GET /api/users/me': cabinet,
      'GET /api/products/p-1': () => product(++seen === 1 ? 3200 : 3900),
    })
    renderPage()

    await waitFor(() => expect(screen.getByText(textIs(formatPrice(6400)))).toBeInTheDocument())

    await toConfirmStep(user)

    expect(await screen.findByText(strings.checkout.updated.title)).toBeInTheDocument()
    // The composition now shows what the server says, and the total is the confirmed one.
    const composition = screen.getByRole('region', { name: strings.checkout.itemsTitle })
    expect(within(composition).getAllByText(textIs(formatPrice(7800)))).not.toHaveLength(0)
    expect(screen.getByText(strings.cart.total)).toBeInTheDocument()
    expect(screen.queryByText(strings.cart.totalEstimate)).not.toBeInTheDocument()
    expect(productCalls()).toBeGreaterThanOrEqual(2)
  })

  it('keeps the filled form when a line turned unavailable and does not send it', async () => {
    const user = userEvent.setup()
    let seen = 0
    gateway({
      'GET /api/users/me': cabinet,
      'GET /api/products/p-1': () =>
        seen++ === 0
          ? product(3200)
          : { ...product(3200), variants: [{ sku: 'sku-50', volumeMl: 50, price: 3200, active: true, inStock: false }] },
    })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)

    expect(await screen.findByText(strings.checkout.blocked.title)).toBeInTheDocument()
    expect(screen.getByText(textIs(`${strings.cart.reasons['out-of-stock']} · ${strings.cart.excludedFromTotal}`))).toBeInTheDocument()
    expect(submitButton()).toBeDisabled()

    fireEvent.click(submitButton())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(orderCalls()).toHaveLength(0)
  })

  it('sends only SKUs, quantities and the address — with an Idempotency-Key', async () => {
    const user = userEvent.setup()
    gateway({ 'GET /api/users/me': cabinet, 'POST /api/order': created })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    const key = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const [call] = orderCalls()
    expect(call.options.headers?.['Idempotency-Key']).toMatch(key)
    expect(call.options.body).toEqual({
      items: [{ sku: 'sku-50', quantity: 2 }],
      delivery: {
        recipientName: 'Оля Петренко',
        recipientPhone: '+380501234567',
        city: 'Київ',
        address: 'Хрещатик, 22',
      },
    })
  })

  it('clears the cart and opens the order only after 201', async () => {
    const user = userEvent.setup()
    gateway({ 'GET /api/users/me': cabinet, 'POST /api/order': created })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    expect(await screen.findByText(strings.order.title)).toBeInTheDocument()
    expect(useCartStore.getState().lines).toEqual([])
  })

  it('fills only the empty profile fields with one complete PUT after the order', async () => {
    const user = userEvent.setup()
    gateway({
      'GET /api/users/me': { profile: { firstName: 'Мария', lastName: '', phone: '', email: '' }, address: undefined },
      'PUT /api/users/me': { profile: { firstName: 'Мария', lastName: 'Петренко', phone: '+380501234567' } },
      'POST /api/order': created,
    })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Мария'))
    await toConfirmStep(user, {
      [strings.checkout.fields.recipientName]: 'Мария',
      [strings.checkout.fields.recipientPhone]: '+380501234567',
      [strings.checkout.fields.city]: 'Київ',
      [strings.checkout.fields.address]: 'Хрещатик, 22',
    })
    fireEvent.click(submitButton())

    await waitFor(() => expect(screen.findByText(strings.order.title)).toBeTruthy())
    const puts = calls.filter((call) => call.options.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].path).toBe('/api/users/me')
    // Complete object: the name the user already had, the surname from the order, and the
    // address carried through even though the profile had none.
    expect(puts[0].options.body).toEqual({
      firstName: 'Мария',
      lastName: 'Петренко',
      phone: '+380501234567',
      email: '',
      address: { city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5', postalCode: '' },
    })
  })

  it('does not touch the profile when there is nothing empty to fill', async () => {
    const user = userEvent.setup()
    gateway({
      'GET /api/users/me': {
        profile: { firstName: 'Оля', lastName: 'Петренко', phone: '+380501234567', email: 'olia@example.com' },
        address: { city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '', isEmpty: false },
      },
      'POST /api/order': created,
    })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    await waitFor(() => expect(screen.findByText(strings.order.title)).toBeTruthy())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls.filter((call) => call.options.method === 'PUT')).toHaveLength(0)
  })

  it('still shows the order when the profile fill fails', async () => {
    const user = userEvent.setup()
    gateway({
      'GET /api/users/me': { profile: { firstName: '', lastName: '', phone: '', email: '' } },
      'PUT /api/users/me': new AppError({ status: 500, message: strings.errors.status[500] }),
      'POST /api/order': created,
    })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue(''))
    await toConfirmStep(user, {
      [strings.checkout.fields.recipientName]: 'Оля Петренко',
      [strings.checkout.fields.recipientPhone]: '+380501234567',
      [strings.checkout.fields.city]: 'Київ',
      [strings.checkout.fields.address]: 'Хрещатик, 22',
    })
    fireEvent.click(submitButton())

    expect(await screen.findByText(strings.order.title)).toBeInTheDocument()
    expect(useCartStore.getState().lines).toEqual([])
  })

  it('keeps the cart and the form on a 409 and repeats the attempt under the same key', async () => {
    const user = userEvent.setup()
    const conflict = new AppError({ status: 409, message: strings.errors.conflict.stock, conflict: 'stock' })
    gateway({ 'GET /api/users/me': cabinet, 'POST /api/order': conflict })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    expect(await screen.findByText(strings.checkout.failed.title)).toBeInTheDocument()
    expect(screen.getByText(textIs(`${strings.errors.conflict.stock} ${strings.checkout.failed.stockHint}`))).toBeInTheDocument()
    expect(useCartStore.getState().lines).toHaveLength(1)
    expect(nameField()).toHaveValue('Оля Петренко')
    expect(screen.queryByText(strings.order.title)).not.toBeInTheDocument()

    const firstKey = orderCalls()[0].options.headers?.['Idempotency-Key']

    // The same request, the same key: the gateway must answer with the order it already made.
    fireEvent.click(screen.getByRole('button', { name: strings.checkout.edit }))
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(2))
    expect(orderCalls()[1].options.headers?.['Idempotency-Key']).toBe(firstKey)
    expect(orderCalls()[1].options.body).toEqual(orderCalls()[0].options.body)
  })

  it('takes a new key once the payload changed', async () => {
    const user = userEvent.setup()
    const conflict = new AppError({ status: 409, message: strings.errors.conflict.stock, conflict: 'stock' })
    gateway({ 'GET /api/users/me': cabinet, 'POST /api/order': conflict })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const firstKey = orderCalls()[0].options.headers?.['Idempotency-Key']

    fireEvent.click(screen.getByRole('button', { name: strings.checkout.edit }))
    await waitFor(() => expect(cityField()).toHaveValue('Київ'))
    await user.clear(cityField())
    await user.type(cityField(), 'Львів')
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(2))
    expect(orderCalls()[1].options.headers?.['Idempotency-Key']).not.toBe(firstKey)
    const body = orderCalls()[1].options.body as { delivery: { city: string } }
    expect(body.delivery.city).toBe('Львів')
  })

  it('puts the gateway field messages under the fields they name', async () => {
    const user = userEvent.setup()
    const invalid = new AppError({
      status: 400,
      message: strings.errors.status[400],
      fieldErrors: { 'delivery.city': 'Город не найден', 'delivery.recipientPhone': 'Телефон занят' },
    })
    gateway({ 'GET /api/users/me': cabinet, 'POST /api/order': invalid })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)
    fireEvent.click(submitButton())

    expect(await screen.findByText('Город не найден')).toBeInTheDocument()
    expect(screen.getByText('Телефон занят')).toBeInTheDocument()
    expect(cityField()).toHaveAccessibleDescription('Город не найден')
    expect(screen.getByLabelText(strings.checkout.fields.recipientPhone)).toHaveAttribute('aria-invalid', 'true')
    // Back to the step where the fix is possible, cart still intact.
    expect(useCartStore.getState().lines).toHaveLength(1)
    expect(screen.getByRole('button', { name: strings.checkout.toConfirm })).toBeInTheDocument()
  })

  it('guards the page while the request is in flight and does not send it twice', async () => {
    const user = userEvent.setup()
    let releaseOrder: (value: unknown) => void = () => {}
    gateway({
      'GET /api/users/me': cabinet,
      'POST /api/order': () => new Promise((resolve) => (releaseOrder = resolve)),
    })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    await toConfirmStep(user)

    let prevented = false
    const during = new Event('beforeunload', { cancelable: true })
    const listener = (event: Event) => {
      prevented = event.defaultPrevented || (event.preventDefault(), event.defaultPrevented)
    }
    window.addEventListener('beforeunload', listener)

    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    expect(submitButton()).toBeDisabled()
    expect(submitButton()).toHaveAccessibleName(strings.checkout.submitting)

    // A second click cannot start a second attempt.
    fireEvent.click(submitButton())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(orderCalls()).toHaveLength(1)

    // The browser prompt is the browser's own; the app only says "do not go yet".
    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    prevented = unload.defaultPrevented

    releaseOrder(created)
    expect(await screen.findByText(strings.order.title)).toBeInTheDocument()

    window.removeEventListener('beforeunload', listener)
    const after = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
    expect(prevented).toBe(true)
  })
})
