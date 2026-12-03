import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderDto } from '@/features/orders/api'
import { cancelOrder, fetchOrder, requestReturn, simulatePayment } from '@/features/orders/api'
import { OrderPage } from '@/features/orders/OrderPage'
import { orderStatusValues } from '@/features/orders/order-status'
import { AppError, normalizeError } from '@/lib/errors'
import { formatDate, formatDateTime, formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

vi.mock('@/features/orders/api', () => ({
  fetchOrder: vi.fn(),
  fetchOrders: vi.fn(),
  cancelOrder: vi.fn(),
  requestReturn: vi.fn(),
  simulatePayment: vi.fn(),
}))

const api = {
  fetchOrder: vi.mocked(fetchOrder),
  cancelOrder: vi.mocked(cancelOrder),
  requestReturn: vi.mocked(requestReturn),
  simulatePayment: vi.mocked(simulatePayment),
}

const id = '2f2a0d2e-6f9b-4f5c-9c1a-7b1a56c0d3e1'
const route = `/orders/${id}`
/**
 * Dates long in the past, on purpose: an unpaid order whose deadline has passed is a real
 * state, and it is the state in which the five-second poll has already stopped — so no test
 * below can be overtaken by a background refetch, whatever the machine clock says.
 */
const createdAt = '2025-12-05T18:00:00Z'
const expiresAt = '2025-12-05T18:30:00Z'

const iris50 = {
  sku: 'ZOR-IRIS-50',
  productId: 'p-1',
  productName: 'Ночной ирис',
  volumeMl: 50,
  unitPrice: 3250,
  quantity: 2,
  lineTotal: 6500,
}

/** The gateway's `OrderResponse`. The page maps it, so the tests feed the wire shape. */
const order = (overrides: OrderDto = {}): OrderDto => ({
  id,
  userId: 'u-1',
  status: 'AWAITING_PAYMENT',
  totalAmount: 6500,
  expiresAt,
  createdAt,
  delivery: {
    recipientName: 'Іван Петренко',
    recipientPhone: '+380501234567',
    city: 'Київ',
    address: 'вул. Хрещатик, 22',
  },
  items: [iris50],
  ...overrides,
})

/** The spec types the status as its enum; an unknown value has to be pushed past the compiler. */
const unknownStatus = (value: string) => ({ status: value as OrderDto['status'] })

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/orders/:id" element={<OrderPage />} />
      </Routes>
    </MemoryRouter>,
    { wrapper },
  )
}

/** The status is the page's one `<h2>`; the product name, the money and the dates are not. */
const statusIs = (label: string) =>
  screen.getByRole('heading', { level: 2, name: label })
const shown = (label: string) =>
  waitFor(() => expect(screen.getByRole('heading', { level: 2, name: label })).toBeInTheDocument())
const button = (name: string) => screen.getByRole('button', { name })
/** With the dialog open, the page button and the dialog button share a name: only one is asked. */
const dialogButton = (name: string) => within(screen.getByRole('dialog')).getByRole('button', { name })

/**
 * The status card's reserved message lines (`HintLine` in `OrderStatusCard`): the space of a
 * sentence is in the document while that sentence can still arrive. Order: the deadline first
 * (held only while the order is unpaid), the payment stub second (held only while the dev stub
 * is offered).
 */
const messageLines = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('p[class*="min-h-"]'))

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchOrder.mockResolvedValue(order())
})

describe('OrderPage', () => {
  it('holds a layout and says what it is doing while the order loads', () => {
    api.fetchOrder.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings.order.title)
    expect(screen.getByRole('status')).toHaveTextContent(strings.order.loading)
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(3)
  })

  it.each(orderStatusValues)('renders the Russian name of the status %s', async (status) => {
    api.fetchOrder.mockResolvedValue(order({ status }))
    renderPage()

    await shown(strings.order.status[status])
  })

  it('shows a status it has never met with its own spelling, and offers nothing for it', async () => {
    api.fetchOrder.mockResolvedValue(order(unknownStatus('PICKED_BY_ALIENS')))
    renderPage()

    await shown(strings.order.unknownStatus.replace('{status}', 'PICKED_BY_ALIENS'))
    expect(screen.queryByRole('button', { name: strings.order.cancel })).toBeNull()
    expect(screen.queryByRole('button', { name: strings.order.requestReturn })).toBeNull()
  })

  it('reads the order back exactly as the order remembers it', async () => {
    const iris100 = { ...iris50, sku: 'ZOR-IRIS-100', volumeMl: 100, unitPrice: 5400, quantity: 1, lineTotal: 5400 }
    api.fetchOrder.mockResolvedValue(order({ totalAmount: 11900, items: [iris50, iris100] }))
    renderPage()

    await shown(strings.order.status.AWAITING_PAYMENT)

    // Money and dates are compared through the same formatter the page uses — if lib/format
    // ever changes its voice, the app cannot end up quoting a price two different ways.
    expect(screen.getByText(textIs(formatPrice(11900)))).toBeInTheDocument()
    expect(screen.getByText(textIs(formatPrice(6500)))).toBeInTheDocument()
    expect(screen.getByText(formatDate(createdAt))).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings.order.title)
    expect(screen.getByText(id)).toBeInTheDocument()

    // Two volumes of one perfume are two lines: the snapshot's own two, not the catalogue's.
    expect(screen.getAllByText('Ночной ирис')).toHaveLength(2)
    expect(screen.getByText(strings.order.volume.replace('{volume}', '100'))).toBeInTheDocument()
    expect(screen.getByText('ZOR-IRIS-100')).toBeInTheDocument()
    expect(screen.getByText(textIs(formatPrice(5400)))).toBeInTheDocument()

    // Delivery is the address this order was given, not the profile's current one.
    expect(screen.getByText('Іван Петренко')).toBeInTheDocument()
    expect(screen.getByText('+380501234567')).toBeInTheDocument()
    expect(screen.getByText('Київ')).toBeInTheDocument()
    expect(screen.getByText('вул. Хрещатик, 22')).toBeInTheDocument()
  })

  it('explains the deadline while an order is unpaid, and stops once it is not', async () => {
    const unpaid = renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)
    expect(
      screen.getByText(strings.order.expiresHint.replace('{date}', formatDateTime(expiresAt))),
    ).toBeInTheDocument()
    unpaid.unmount()

    vi.clearAllMocks()
    api.fetchOrder.mockResolvedValue(order({ status: 'PAID' }))
    renderPage()
    await shown(strings.order.status.PAID)
    expect(screen.queryByText(/Заказ будет отменён/)).toBeNull()
  })

  it('holds the space of the deadline line only while the order can still be unpaid', async () => {
    const unpaid = renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)
    expect(messageLines(unpaid.container)[0]).toHaveTextContent(
      strings.order.expiresHint.replace('{date}', formatDateTime(expiresAt)),
    )
    unpaid.unmount()

    vi.clearAllMocks()
    api.fetchOrder.mockResolvedValue(order({ status: 'PAID' }))
    const paid = renderPage()
    await shown(strings.order.status.PAID)

    // A paid order will never be told about a payment deadline again, so the line it sat on is
    // gone with it: the order number and the buttons come up close under the date instead of
    // across an empty reserved line (owner request on the spacing of the order page).
    expect(screen.queryByText(/Заказ будет отменён/)).toBeNull()
    expect(messageLines(paid.container)).toHaveLength(0)
  })

  it('says so plainly when the order does not exist', async () => {
    api.fetchOrder.mockRejectedValue(normalizeError(404, { traceId: 'trace-404' }, {}))
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: strings.order.notFoundTitle })).toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(strings.errors.status[404])
    // The trace id is offered as a support code; the backend's own words never appear.
    expect(screen.getByText('trace-404')).toBeInTheDocument()
    expect(screen.queryByText('Ночной ирис')).toBeNull()
  })

  it('says so plainly when the order belongs to somebody else', async () => {
    api.fetchOrder.mockRejectedValue(normalizeError(403, {}, {}))
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: strings.states.errorTitle })).toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(strings.errors.status[403])
  })

  it('re-reads the order when the customer asks it to', async () => {
    renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    fireEvent.click(button(strings.order.refresh))
    await waitFor(() => expect(api.fetchOrder).toHaveBeenCalledTimes(2))
  })

  it('shows the dev-only payment button while the order waits for payment, and never after', async () => {
    const unpaid = renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)
    expect(button(strings.order.devPay)).toBeInTheDocument()
    unpaid.unmount()

    vi.clearAllMocks()
    api.fetchOrder.mockResolvedValue(order({ status: 'PAID' }))
    renderPage()
    await shown(strings.order.status.PAID)
    expect(screen.queryByRole('button', { name: strings.order.devPay })).toBeNull()
  })

  it('sends the dev payment stub and then reads the order again', async () => {
    api.simulatePayment.mockResolvedValue(undefined)
    renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    fireEvent.click(button(strings.order.devPay))
    await waitFor(() => expect(api.simulatePayment).toHaveBeenCalledWith(id))
    // `202 Accepted` has no body: the page must come back for the answer.
    await waitFor(() => expect(api.fetchOrder).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('status')).toHaveTextContent(strings.order.devPayHint)
  })

  it('holds the place of the payment message before it is sent', async () => {
    // A dev-only promise: the stub and its line exist in a dev build only (requirements §1).
    api.simulatePayment.mockResolvedValue(undefined)
    const unpaid = renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    // The live region is already there, empty: the sentence fills a space the page holds, it
    // does not create one under the buttons.
    const slot = messageLines(unpaid.container)[1]
    expect(slot).toBeEmptyDOMElement()

    fireEvent.click(button(strings.order.devPay))
    await waitFor(() => expect(slot).toHaveTextContent(strings.order.devPayHint))
  })
})

describe('OrderPage — cancelling', () => {
  it('asks first, and sends nothing if the answer is no', async () => {
    renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    fireEvent.click(button(strings.order.cancel))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: strings.order.confirm.reject }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.cancelOrder).not.toHaveBeenCalled()
    expect(statusIs(strings.order.status.AWAITING_PAYMENT)).toBeInTheDocument()
  })

  it('shows the order in its new status after a confirmed cancel', async () => {
    api.cancelOrder.mockResolvedValue(order({ status: 'CANCELLED' }))
    renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    fireEvent.click(button(strings.order.cancel))
    fireEvent.click(dialogButton(strings.order.cancel))

    await shown(strings.order.status.CANCELLED)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.cancelOrder).toHaveBeenCalledTimes(1)
    // The response body replaced the cache: no second read, and a cancelled order offers
    // nothing further.
    expect(api.fetchOrder).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: strings.order.cancel })).toBeNull()
  })

  it('keeps the question open with the backend’s reason when the cancel is refused', async () => {
    api.cancelOrder.mockRejectedValue(normalizeError(409, { traceId: 'trace-9' }, { conflict: 'cancel' }))
    renderPage()
    await shown(strings.order.status.AWAITING_PAYMENT)

    fireEvent.click(button(strings.order.cancel))
    fireEvent.click(dialogButton(strings.order.cancel))

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(strings.errors.conflict.cancel),
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // Nothing happened, and the screen still says what it said before.
    expect(statusIs(strings.order.status.AWAITING_PAYMENT)).toBeInTheDocument()
    expect(api.fetchOrder).toHaveBeenCalledTimes(1)
  })
})

describe('OrderPage — requesting a return', () => {
  it('offers it at PAID, confirms first, then shows the requested state', async () => {
    api.fetchOrder.mockResolvedValue(order({ status: 'PAID' }))
    api.requestReturn.mockResolvedValue(order({ status: 'RETURN_REQUESTED' }))
    renderPage()
    await shown(strings.order.status.PAID)

    // The hint map: a paid order is offered a return, never a cancel.
    expect(screen.queryByRole('button', { name: strings.order.cancel })).toBeNull()
    fireEvent.click(button(strings.order.requestReturn))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(api.requestReturn).not.toHaveBeenCalled()

    fireEvent.click(dialogButton(strings.order.requestReturn))
    await shown(strings.order.status.RETURN_REQUESTED)
    expect(api.requestReturn).toHaveBeenCalledWith(id)
  })

  it('shows the refusal text of a return the backend will not accept', async () => {
    api.fetchOrder.mockResolvedValue(order({ status: 'SHIPPED' }))
    api.requestReturn.mockRejectedValue(
      new AppError({ status: 409, conflict: 'return', message: strings.errors.conflict.return }),
    )
    renderPage()
    await shown(strings.order.status.SHIPPED)

    fireEvent.click(button(strings.order.requestReturn))
    fireEvent.click(dialogButton(strings.order.requestReturn))

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(strings.errors.conflict.return),
    )
    expect(statusIs(strings.order.status.SHIPPED)).toBeInTheDocument()
  })

  it('offers nothing at all where nothing can be done', async () => {
    for (const status of ['RETURN_REQUESTED', 'RETURNED', 'CANCELLED', 'EXPIRED'] as const) {
      vi.clearAllMocks()
      api.fetchOrder.mockResolvedValue(order({ status }))
      const { unmount } = renderPage()
      await shown(strings.order.status[status])

      expect(screen.queryByRole('button', { name: strings.order.cancel })).toBeNull()
      expect(screen.queryByRole('button', { name: strings.order.requestReturn })).toBeNull()
      unmount()
    }
  })
})
