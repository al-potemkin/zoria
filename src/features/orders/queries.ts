import { useRef } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelOrder, fetchOrder, fetchOrders, requestReturn, simulatePayment } from '@/features/orders/api'
import { toOrderListView, toOrderView, type OrderView } from '@/features/orders/mappers'
import { isAwaitingPayment, type OrderAction } from '@/features/orders/order-status'

/**
 * Server state for one order (AGENTS.md §5 — TanStack Query owns it, nothing is copied into a
 * store). The keys are shared with the order history of the cabinet, so an action taken here
 * is visible there without a second request.
 *
 * TanStack can poll but cannot *schedule*, so the refresh strategy of requirements §1 (poll
 * about every 5 s while `AWAITING_PAYMENT`, stop at `expiresAt` or after about 2 minutes,
 * refresh on window focus) is spelled out here as `nextPollMs` — a pure function the tests
 * run over a simulated timeline, which is the only way to prove a schedule without waiting
 * for one.
 */
export const orderKeys = {
  all: ['orders'] as const,
  list: () => [...orderKeys.all, 'list'] as const,
  /** The cabinet's «Мои заказы» — the pages of one scroll, kept as separate cache entries. */
  history: (size: number) => [...orderKeys.list(), { size, infinite: true }] as const,
  detail: () => [...orderKeys.all, 'detail'] as const,
  one: (orderId: string) => [...orderKeys.detail(), orderId] as const,
}

/** Owner decision (requirements §1): five seconds between looks, two minutes of looking. */
export const polling = { everyMs: 5_000, budgetMs: 120_000 } as const

type PollInput = {
  status: string | null
  /** ISO deadline from `OrderResponse.expiresAt`, if the backend sent one. */
  expiresAt: string | null
  /** Milliseconds this page has been watching this order. */
  elapsedMs: number
  /** Injectable clock, so a test simulates the waiting instead of sleeping through it. */
  now?: number
}

/**
 * Wait this long, or `false` to stop asking. Two reasons to stop, and both of them are the
 * point: the deadline has passed, so the order has expired or been cancelled and another
 * request answers nothing new; or the page has watched for two minutes, so a customer who
 * stays is still served by «Обновить» and by the focus refresh, but the app stops spending
 * requests on a number that has stopped moving.
 */
export function nextPollMs({ status, expiresAt, elapsedMs, now = Date.now() }: PollInput): number | false {
  if (!isAwaitingPayment(status)) return false
  if (elapsedMs >= polling.budgetMs) return false

  if (expiresAt) {
    const deadline = Date.parse(expiresAt)
    // A deadline we cannot read is no deadline: asking once more is cheaper than guessing.
    if (!Number.isNaN(deadline) && deadline <= now) return false
  }

  return polling.everyMs
}

/**
 * The order page's own read. `orderId` is the `{id}` of the route; the gateway answers `403`
 * for somebody else's order and `404` for one that does not exist, and `ErrorState` says which
 * of the two it was.
 */
export function useOrder(orderId: string) {
  // The polling budget starts when this page first asks about this order, and a mount is the
  // natural start: leaving and coming back is a new look at the order.
  const startedAt = useRef(0)
  const elapsedMs = (): number => {
    if (startedAt.current === 0) startedAt.current = Date.now()
    return Date.now() - startedAt.current
  }

  return useQuery({
    queryKey: orderKeys.one(orderId),
    queryFn: ({ signal }) => fetchOrder(orderId, signal).then(toOrderView),
    // Globally the app does not refetch on focus (a silent price change under a half-written
    // checkout form is worse than a stale one); an order page is the opposite case — the
    // status moves through Kafka while the customer reads other tabs (requirements §1).
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      nextPollMs({
        status: query.state.data?.status ?? null,
        expiresAt: query.state.data?.expiresAt ?? null,
        elapsedMs: elapsedMs(),
      }),
    // The tab may be in the background when the next tick falls due; a background order page
    // does not need the request.
    refetchIntervalInBackground: false,
  })
}

/**
 * «Мои заказы» in the cabinet (F9). The requirements fix the page size at 20. The list shares
 * `orderKeys.list()` with the order page, so a cancel or a return there is a changed row here without a
 * second request.
 */
export const historySize = 20

/**
 * The same history, one page at a time, each page asked for when the customer reaches the bottom of
 * the list (owner request, 2026-12-04: «убери кнопки Далее/Назад и сделай бесконечную прокрутку»).
 *
 * `useInfiniteQuery` rather than a page counter in the component: the pages stay separate cache
 * entries, so returning to the cabinet does not re-read what is already on screen, and a status
 * change on any of them is still the one invalidation of `orderKeys.list()` that the order page
 * writes to. `getNextPageParam` stops at the gateway's `totalPages`, never at a number of ours; a
 * gateway that answers `null` there has no idea how many pages there are, so nothing further is
 * promised and the first page is what the customer sees.
 */
export function useOrderHistoryPages() {
  return useInfiniteQuery({
    queryKey: orderKeys.history(historySize),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      fetchOrders(pageParam, historySize, signal).then(toOrderListView),
    getNextPageParam: (lastPage) => {
      const next = lastPage.page + 1
      return lastPage.totalPages !== null && next < lastPage.totalPages ? next : undefined
    },
  })
}

/**
 * Cancel / request a return. The response body is the order in its new state, so it replaces
 * the cache outright instead of firing a second request (requirements §1), and the history
 * list is invalidated because the row there shows the status too. A `409` gets no special
 * treatment: the backend owns the state machine, and `AppError` already carries the Russian
 * sentence that belongs to this operation.
 */
export function useOrderAction(orderId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (action: OrderAction): Promise<OrderView> =>
      (action === 'cancel' ? cancelOrder(orderId) : requestReturn(orderId)).then(toOrderView),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.one(orderId), order)
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() })
    },
  })
}

/**
 * «Оплатить (тест)» — the payment stub, rendered only in a dev build. `202 Accepted` carries
 * no body and the status changes asynchronously, so the one honest thing to do afterwards is
 * to re-read the order (requirements §1).
 */
export function useDevPayment(orderId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (): Promise<void> => simulatePayment(orderId),
    onSuccess: () => {
      void queryClient.refetchQueries({ queryKey: orderKeys.one(orderId) })
    },
  })
}
