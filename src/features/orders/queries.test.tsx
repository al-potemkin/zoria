import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderDto } from '@/features/orders/api'
import { cancelOrder, fetchOrder, requestReturn, simulatePayment } from '@/features/orders/api'
import {
  nextPollMs,
  orderKeys,
  polling,
  useDevPayment,
  useOrder,
  useOrderAction,
} from '@/features/orders/queries'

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

/** A fixture in the gateway's `OrderResponse` shape: the hook maps it, so tests feed the wire. */
const order = (overrides: OrderDto = {}): OrderDto => ({
  id,
  userId: 'u-1',
  status: 'AWAITING_PAYMENT',
  totalAmount: 6500,
  expiresAt: '2026-12-05T18:30:00Z',
  createdAt: '2026-12-05T18:00:00Z',
  delivery: {
    recipientName: 'Ivan Petrenko',
    recipientPhone: '+380501234567',
    city: 'Kyiv',
    address: 'Khreshchatyk St, 22',
  },
  items: [
    {
      sku: 's-1',
      productId: 'p-1',
      productName: 'Ночной ирис',
      volumeMl: 50,
      unitPrice: 3250,
      quantity: 2,
      lineTotal: 6500,
    },
  ],
  ...overrides,
})

/** One client per test, built once: a provider that re-creates it on every render refetches. */
function setup(options: { gcTime?: number } = {}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: options.gcTime ?? 0, staleTime: Infinity },
    },
  })
  return {
    client,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('nextPollMs — the refresh strategy of requirements §1', () => {
  const now = Date.parse('2026-12-05T18:00:00Z')
  const watching = { now, elapsedMs: 0, expiresAt: '2026-12-05T18:30:00Z' }

  it('looks again in five seconds while the order is still unpaid', () => {
    expect(nextPollMs({ ...watching, status: 'AWAITING_PAYMENT' })).toBe(polling.everyMs)
  })

  it('stops looking at an order that has already reached a verdict', () => {
    for (const status of [
      'PAID',
      'SHIPPED',
      'RETURN_REQUESTED',
      'RETURNED',
      'CANCELLED',
      'EXPIRED',
    ]) {
      expect(nextPollMs({ ...watching, status })).toBe(false)
    }
    expect(nextPollMs({ ...watching, status: null })).toBe(false)
  })

  it('stops at the deadline the backend set', () => {
    expect(nextPollMs({ ...watching, status: 'AWAITING_PAYMENT', now: now + 25 * 60_000 })).toBe(
      polling.everyMs,
    )
    expect(nextPollMs({ ...watching, status: 'AWAITING_PAYMENT', now: now + 31 * 60_000 })).toBe(false)
  })

  it('gives up after two minutes of watching, deadline or no deadline', () => {
    expect(
      nextPollMs({ ...watching, status: 'AWAITING_PAYMENT', elapsedMs: polling.budgetMs - 1 }),
    ).toBe(polling.everyMs)
    expect(nextPollMs({ ...watching, status: 'AWAITING_PAYMENT', elapsedMs: polling.budgetMs })).toBe(
      false,
    )
    expect(
      nextPollMs({ status: 'AWAITING_PAYMENT', expiresAt: null, elapsedMs: polling.budgetMs + 60_000, now }),
    ).toBe(false)
  })

  it('keeps asking when a deadline is there but cannot be read', () => {
    expect(nextPollMs({ ...watching, status: 'AWAITING_PAYMENT', expiresAt: 'not a date' })).toBe(
      polling.everyMs,
    )
  })

  it('runs the whole two minutes and then stops: 24 looks of five seconds', () => {
    let elapsedMs = 0
    let looks = 0

    // The scheduler the library does not give us, simulated: ask, wait what it says, repeat.
    for (let clock = now; clock < now + polling.budgetMs + polling.everyMs; clock += polling.everyMs) {
      const wait = nextPollMs({ status: 'AWAITING_PAYMENT', expiresAt: null, elapsedMs, now: clock })
      if (wait === false) break
      looks += 1
      elapsedMs += wait
    }

    expect(looks).toBe(polling.budgetMs / polling.everyMs)
  })
})

describe('useOrder + useOrderAction', () => {
  it('reads the order once and shows its status', async () => {
    const { wrapper } = setup()
    api.fetchOrder.mockResolvedValue(order())

    const { result } = renderHook(() => ({ order: useOrder(id), action: useOrderAction(id) }), {
      wrapper,
    })

    await waitFor(() => expect(result.current.order.data?.status).toBe('AWAITING_PAYMENT'))
    expect(api.fetchOrder).toHaveBeenCalledTimes(1)
  })

  it('replaces the cached order with the cancel response instead of reading it again', async () => {
    const { wrapper } = setup()
    api.fetchOrder.mockResolvedValue(order())
    api.cancelOrder.mockResolvedValue(order({ status: 'CANCELLED' }))

    const { result } = renderHook(() => ({ order: useOrder(id), action: useOrderAction(id) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.order.data?.status).toBe('AWAITING_PAYMENT'))

    result.current.action.mutate('cancel')
    await waitFor(() => expect(result.current.order.data?.status).toBe('CANCELLED'))

    // The response body *is* the new state. A second GET after a successful POST would put a
    // later, different truth on the screen than the one the backend just answered with.
    expect(api.fetchOrder).toHaveBeenCalledTimes(1)
    expect(api.cancelOrder).toHaveBeenCalledWith(id)
    // The snapshot survives the swap: the items are still the order's own.
    expect(result.current.order.data?.items[0]?.name).toBe('Ночной ирис')
  })

  it('marks the order list stale so the cabinet cannot keep showing the old status', async () => {
    // The list here has no observer (the cabinet is not on screen), so it needs a gcTime that
    // outlives the test — otherwise it is collected before the action ever reaches it.
    const { client, wrapper } = setup({ gcTime: 60_000 })
    const listKey = orderKeys.history(20)
    client.setQueryData(listKey, { orders: [{ id, status: 'AWAITING_PAYMENT' }] })

    api.fetchOrder.mockResolvedValue(order())
    api.cancelOrder.mockResolvedValue(order({ status: 'CANCELLED' }))

    const { result } = renderHook(() => ({ order: useOrder(id), action: useOrderAction(id) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.order.data?.status).toBe('AWAITING_PAYMENT'))

    result.current.action.mutate('cancel')
    await waitFor(() => expect(result.current.order.data?.status).toBe('CANCELLED'))

    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true)
  })

  it('sends a return to the return endpoint, and keeps the two actions apart', async () => {
    const { wrapper } = setup()
    api.fetchOrder.mockResolvedValue(order({ status: 'PAID' }))
    api.requestReturn.mockResolvedValue(order({ status: 'RETURN_REQUESTED' }))

    const { result } = renderHook(() => ({ order: useOrder(id), action: useOrderAction(id) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.order.data?.status).toBe('PAID'))

    result.current.action.mutate('return')
    await waitFor(() => expect(result.current.order.data?.status).toBe('RETURN_REQUESTED'))

    expect(api.requestReturn).toHaveBeenCalledWith(id)
    expect(api.cancelOrder).not.toHaveBeenCalled()
  })
})

describe('useDevPayment', () => {
  it('calls the payment stub for this order and reads the order again afterwards', async () => {
    const { wrapper } = setup()
    api.fetchOrder.mockResolvedValue(order())
    api.simulatePayment.mockResolvedValue(undefined)

    const { result } = renderHook(() => ({ order: useOrder(id), pay: useDevPayment(id) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.order.data?.status).toBe('AWAITING_PAYMENT'))

    result.current.pay.mutate()
    await waitFor(() => expect(result.current.pay.isSuccess).toBe(true))

    expect(api.simulatePayment).toHaveBeenCalledWith(id)
    // `202 Accepted` carries no body: the new status can only come from a fresh read.
    await waitFor(() => expect(api.fetchOrder).toHaveBeenCalledTimes(2))
  })
})
