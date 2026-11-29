import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const product = (price: number, inStock = true): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  variants: [{ sku: 'sku-50', volumeMl: 50, price, active: true, inStock }],
})

/** The raw `ProfileResponse` of `GET /api/users/me`, not the cabinet view model. */
const profile = {
  firstName: 'Оля',
  lastName: 'Петренко',
  email: 'olia@example.com',
  phone: '+380501234567',
  address: { city: 'Київ', addressLine: 'Хрещатик, 22' },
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

const uuidKey = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** What the gateway saw, in the order it saw it. */
type Call = { path: string; options: ApiRequestOptions }
let calls: Call[]

/**
 * The gateway, stubbed per `"METHOD /path"`. Anything not listed answers like the real one
 * would for a product detail; an unknown path is a test bug, so it throws.
 */
function gateway(handlers: Record<string, unknown>) {
  calls = []
  api.mockImplementation(async (path: string, options: ApiRequestOptions = {}) => {
    calls.push({ path, options })

    const key = `${options.method ?? 'GET'} ${path}`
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

const field = (label: string): HTMLInputElement => screen.getByLabelText(label)
const nameField = () => field(strings.checkout.fields.recipientName)
const phoneField = () => field(strings.checkout.fields.recipientPhone)
const cityField = () => field(strings.checkout.fields.city)
const addressField = () => field(strings.checkout.fields.address)

const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name })
const continueButton = () => button(strings.checkout.toConfirm)
const submitButton = () => button(strings.checkout.submit)
/** While the request is in flight the button says so, which changes its accessible name. */
const busyButton = () => button(strings.checkout.submitting)
/** Present as soon as the form fields exist, i.e. the profile attempt has settled. */
const formReady = async (): Promise<void> => {
  await screen.findByLabelText(strings.checkout.fields.recipientName)
}

/** Types into a field and leaves it, which is when this form reports a problem. */
function typeInto(target: HTMLInputElement, value: string): void {
  fireEvent.change(target, { target: { value } })
  fireEvent.blur(target)
}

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

/** Overrides what the profile did not prefill, then moves to the confirmation step. */
async function toConfirmStep(values: Record<string, string> = {}): Promise<void> {
  await formReady()
  for (const [label, value] of Object.entries(values)) {
    typeInto(field(label), value)
  }
  fireEvent.click(continueButton())
  await waitFor(() => expect(submitButton()).toBeInTheDocument())
}

beforeEach(() => {
  api.mockReset()
  localStorage.clear()
  useCartStore.setState({ lines: [stored()] })
})

describe('CheckoutPage', () => {
  it('shows the composition and the four contract fields, and nothing about payment', async () => {
    gateway({ 'GET /api/users/me': profile })
    renderPage()

    expect(await screen.findByText('Écharde')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: strings.checkout.deliveryTitle })).toBeInTheDocument()
    for (const label of Object.values(strings.checkout.fields)) {
      expect(field(label)).toBeInTheDocument()
    }
    // The button is «Оформить заказ», never a payment word (AGENTS.md §7).
    expect(screen.queryByText(/оплат/i)).not.toBeInTheDocument()
  })

  it('is honest about an empty cart instead of showing a form', async () => {
    useCartStore.setState({ lines: [] })
    gateway({ 'GET /api/users/me': profile })
    renderPage()

    expect(await screen.findByText(strings.cart.empty)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('prefills name, phone and address from the profile', async () => {
    gateway({ 'GET /api/users/me': profile })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    expect(phoneField()).toHaveValue('+380501234567')
    expect(cityField()).toHaveValue('Київ')
    expect(addressField()).toHaveValue('Хрещатик, 22')
  })

  it('lets the user type everything when the profile cannot be read', async () => {
    gateway({ 'GET /api/users/me': new AppError({ status: 500, message: strings.errors.status[500] }) })
    renderPage()

    await formReady()
    expect(nameField()).toHaveValue('')
    expect(phoneField()).toHaveValue('')
  })

  it('refuses an empty required field and sends nothing', async () => {
    gateway({ 'GET /api/users/me': profile })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    typeInto(phoneField(), '')
    fireEvent.click(continueButton())

    expect(await screen.findByText(strings.checkout.errors.required)).toBeInTheDocument()
    expect(phoneField()).toHaveAccessibleDescription(strings.checkout.errors.required)
    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('refuses a phone the order contract would reject, before asking the gateway', async () => {
    gateway({ 'GET /api/users/me': profile })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    typeInto(phoneField(), '+3805012')
    expect(await screen.findByText(strings.checkout.errors.phone)).toBeInTheDocument()

    fireEvent.click(continueButton())
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByRole('button', { name: strings.checkout.submit })).not.toBeInTheDocument()
    expect(orderCalls()).toHaveLength(0)
  })

  it('leaves the phone empty when the stored profile number is not a valid order phone', async () => {
    gateway({ 'GET /api/users/me': { ...profile, phone: '+38050123' } })
    renderPage()

    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))
    expect(phoneField()).toHaveValue('')
    // The format lives inside the box now: an example that leaves when the customer types.
    expect(phoneField()).toHaveAttribute('placeholder', strings.checkout.placeholders.recipientPhone)
  })

  it('refreshes the lines before the confirmation and shows the new total', async () => {
    let seen = 0
    gateway({
      'GET /api/users/me': profile,
      'GET /api/products/p-1': () => product(++seen === 1 ? 3200 : 3900),
    })
    renderPage()

    expect(await screen.findAllByText(textIs(formatPrice(6400)))).toHaveLength(2)

    await toConfirmStep()

    expect(await screen.findByText(strings.checkout.updated.title)).toBeInTheDocument()
    const composition = screen.getByRole('region', { name: strings.checkout.itemsTitle })
    expect(within(composition).getAllByText(textIs(formatPrice(7800)))).not.toHaveLength(0)
    expect(screen.getByText(strings.cart.total)).toBeInTheDocument()
    expect(screen.queryByText(strings.cart.totalEstimate)).not.toBeInTheDocument()
    expect(productCalls()).toBeGreaterThanOrEqual(2)
  })

  it('keeps the filled form when a line turned unavailable and refuses to send it', async () => {
    let seen = 0
    gateway({
      'GET /api/users/me': profile,
      'GET /api/products/p-1': () => (seen++ === 0 ? product(3200) : product(3200, false)),
    })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()

    expect(await screen.findByText(strings.checkout.blocked.title)).toBeInTheDocument()
    expect(
      screen.getByText(textIs(`${strings.cart.reasons['out-of-stock']} · ${strings.cart.excludedFromTotal}`)),
    ).toBeInTheDocument()
    // While a line is not orderable there is no way to send the cart at all.
    expect(submitButton()).toBeDisabled()
    expect(orderCalls()).toHaveLength(0)
  })

  it('sends only SKUs, quantities and the address — with an Idempotency-Key', async () => {
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': created })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const [call] = orderCalls()
    expect(call.options.headers?.['Idempotency-Key']).toMatch(uuidKey)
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
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': created })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())

    expect(await screen.findByText(strings.order.title)).toBeInTheDocument()
    expect(useCartStore.getState().lines).toEqual([])
  })

  it('fills only the empty profile fields with one complete PUT after the order', async () => {
    gateway({
      'GET /api/users/me': { firstName: 'Мария' },
      'PUT /api/users/me': {
        firstName: 'Мария',
        lastName: 'Петренко',
        phone: '+380501234567',
        address: { city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5' },
      },
      'POST /api/order': created,
    })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Мария'))

    await toConfirmStep({
      [strings.checkout.fields.recipientPhone]: '+380501234567',
      [strings.checkout.fields.city]: 'Київ',
      [strings.checkout.fields.address]: 'Хрещатик, 22',
    })
    fireEvent.click(submitButton())

    await waitFor(() => expect(calls.some((call) => call.options.method === 'PUT')).toBe(true))
    const puts = calls.filter((call) => call.options.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].path).toBe('/api/users/me')
    // Complete object: the name the user already had, the surname taken from the order, and an
    // address built from the order because the profile had none.
    expect(puts[0].options.body).toEqual({
      firstName: 'Мария',
      lastName: 'Петренко',
      phone: '+380501234567',
      email: '',
      address: { city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5', postalCode: '' },
    })
  })

  it('does not touch the profile when there is nothing empty to fill', async () => {
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': created })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    expect(calls.filter((call) => call.options.method === 'PUT')).toHaveLength(0)
  })

  it('still shows the order when the profile fill fails', async () => {
    gateway({
      'GET /api/users/me': {},
      'PUT /api/users/me': new AppError({ status: 500, message: strings.errors.status[500] }),
      'POST /api/order': created,
    })
    renderPage()
    await formReady()
    expect(nameField()).toHaveValue('')

    await toConfirmStep({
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
    const conflict = new AppError({ status: 409, message: strings.errors.conflict.stock, conflict: 'stock' })
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': conflict })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))

    expect(screen.getByText(strings.checkout.failed.title)).toBeInTheDocument()
    expect(
      screen.getByText(textIs(`${strings.errors.conflict.stock} ${strings.checkout.failed.stockHint}`)),
    ).toBeInTheDocument()
    expect(useCartStore.getState().lines).toHaveLength(1)
    expect(screen.queryByText(strings.order.title)).not.toBeInTheDocument()
    // Step two is still on screen, with the values the user typed.
    expect(submitButton()).toBeEnabled()

    const firstKey = orderCalls()[0].options.headers?.['Idempotency-Key']

    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(2))
    // The same request retries under the same key: the gateway answers with the order it made.
    expect(orderCalls()[1].options.headers?.['Idempotency-Key']).toBe(firstKey)
    expect(orderCalls()[1].options.body).toEqual(orderCalls()[0].options.body)
  })

  it('takes a new key once the payload changed', async () => {
    const conflict = new AppError({ status: 409, message: strings.errors.conflict.stock, conflict: 'stock' })
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': conflict })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const firstKey = orderCalls()[0].options.headers?.['Idempotency-Key']

    fireEvent.click(button(strings.checkout.edit))
    await waitFor(() => expect(cityField()).toHaveValue('Київ'))
    await toConfirmStep({ [strings.checkout.fields.city]: 'Львів' })
    fireEvent.click(submitButton())

    await waitFor(() => expect(orderCalls()).toHaveLength(2))
    expect(orderCalls()[1].options.headers?.['Idempotency-Key']).not.toBe(firstKey)
    expect((orderCalls()[1].options.body as { delivery: { city: string } }).delivery.city).toBe('Львів')
  })

  it('puts the gateway field messages under the fields they name', async () => {
    const invalid = new AppError({
      status: 400,
      message: strings.errors.status[400],
      fieldErrors: { 'delivery.city': 'Город не найден', 'delivery.recipientPhone': 'Телефон занят' },
    })
    gateway({ 'GET /api/users/me': profile, 'POST /api/order': invalid })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))

    // Back to the step where the fix is possible, cart still intact.
    expect(await screen.findByText('Город не найден')).toBeInTheDocument()
    expect(screen.getByText('Телефон занят')).toBeInTheDocument()
    expect(cityField()).toHaveAccessibleDescription('Город не найден')
    expect(phoneField()).toHaveAttribute('aria-invalid', 'true')
    expect(useCartStore.getState().lines).toHaveLength(1)
    expect(continueButton()).toBeInTheDocument()
  })

  it('guards the page while the request is in flight and does not send it twice', async () => {
    let releaseOrder: (value: unknown) => void = () => {}
    gateway({
      'GET /api/users/me': profile,
      'POST /api/order': () => new Promise((resolve) => (releaseOrder = resolve)),
    })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Оля Петренко'))

    await toConfirmStep()
    fireEvent.click(submitButton())
    await waitFor(() => expect(orderCalls()).toHaveLength(1))

    expect(busyButton()).toBeDisabled()
    expect(busyButton()).toHaveAccessibleName(strings.checkout.submitting)

    // A second click cannot start a second attempt.
    fireEvent.click(busyButton())
    expect(orderCalls()).toHaveLength(1)

    // While the answer is out, leaving the page is stopped; the browser owns the wording.
    const during = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(during)
    expect(during.defaultPrevented).toBe(true)

    releaseOrder(created)
    expect(await screen.findByText(strings.order.title)).toBeInTheDocument()

    // Once it is over, the guard is off again.
    const after = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
  })
})
