import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryOptions,
} from '@tanstack/react-query'
import {
  confirmReturn,
  fetchManageOrder,
  fetchOrderPage,
  rejectReturn,
  shipOrder,
  type OrderDto,
  type OrderPageDto,
  type OrderSummaryDto,
} from '@/features/admin/orders/api'
import type { OrderFilters } from '@/features/admin/orders/filters'
import { adminKeys } from '@/features/admin/query-keys'
import { toTableView, type OrderTableView } from '@/features/admin/orders/mappers'
import { REREAD_DELAY_MS, useDelayedReread } from '@/features/admin/useDelayedReread'
import type { ManagerOrderAction } from '@/features/orders/order-status'
import type { AppError } from '@/lib/errors'

/**
 * Reading the orders panel and deciding an order, on TanStack Query — the gateway owns this data,
 * so nothing of it is copied into component state.
 *
 * The keys hang off `adminKeys.all`, the one node every management panel shares. A decision in this
 * panel therefore settles both lists of the section, which is the honest scope: a shipped order is
 * stock that left the warehouse, and the whole `['admin']` prefix is two lists a manager reads one
 * after the other.
 */
export const orderKeys = {
  all: [...adminKeys.all, 'orders'] as const,
  /** One page of the list, filters included: a filtered page is a different answer, not a newer one. */
  list: (filters: OrderFilters) => [...orderKeys.all, 'list', filters] as const,
  detail: (id: string) => [...orderKeys.all, 'order', id] as const,
}

/**
 * The list as the page consumes it: the rows and the wrapper's page counts, mapped out of the DTO
 * in `select`, plus the loading flags the page needs to know whether what it is looking at is on
 * its way. The shape is deliberately the same one the stock panel returns — a manager moving
 * between the two panels should meet one kind of table twice.
 */
export type OrdersTableState = {
  view: OrderTableView
  error: unknown
  isPending: boolean
  isFetching: boolean
  refetch: () => void
}

/** The query for one page of the list. Exported so a test can ask what the panel would fetch. */
export function ordersTableOptions(
  filters: OrderFilters,
): UseQueryOptions<OrderPageDto, AppError, OrderTableView> {
  return {
    queryKey: orderKeys.list(filters),
    queryFn: ({ signal }) => fetchOrderPage(filters, signal),
    // A request that failed is not made again and again: the error is the answer, and the manager
    // decides whether to ask again. Same rule as the stock list.
    retry: false,
    // The rows of the previous page stay visible while the next one is on its way: a table that
    // empties itself for every click of the pager is unreadable.
    placeholderData: keepPreviousData,
    select: (page: OrderPageDto) => toTableView(page),
  }
}

/**
 * The list, plus the scheduled re-read of the panel's own key.
 *
 * `useDelayedReread` is mounted once here, as it is in the stock panel: the queue the manager is
 * looking at is decided by an order service that also listens to the warehouse, so a page of the
 * table is refreshed once in a while without the manager pressing anything. Mutations add their own
 * one-shot reread on top; the timers do not stack.
 */
export function useOrdersTable(filters: OrderFilters): OrdersTableState {
  const query = useQuery(ordersTableOptions(filters))
  useDelayedReread(orderKeys.all)

  return {
    view: query.data ?? { rows: [], page: null, size: null, totalElements: null, totalPages: null },
    error: query.error,
    isPending: query.isPending,
    isFetching: query.isFetching,
    refetch: () => void query.refetch(),
  }
}

/** The order card, or nothing when no card is open. */
export function orderCardOptions(id: string | null): UseQueryOptions<OrderDto | undefined, AppError> {
  return {
    queryKey: orderKeys.detail(id ?? ''),
    queryFn: ({ signal }) => (id ? fetchManageOrder(id, signal) : Promise.resolve(undefined)),
    enabled: id !== null,
    retry: false,
    // Just read is not yet stale: the same four seconds the panel trusts everywhere else.
    staleTime: REREAD_DELAY_MS,
  }
}

export function useOrderCard(id: string | null) {
  const query = useQuery(orderCardOptions(id))

  return {
    order: query.data,
    isLoading: query.isPending,
    error: query.error ?? null,
    refetch: () => void query.refetch(),
  }
}

/** The three transitions the panel offers, named by what the manager asked for. */
export type OrderAction = ManagerOrderAction

const actionOf: Record<OrderAction, (id: string) => Promise<OrderDto | undefined>> = {
  ship: shipOrder,
  confirmReturn,
  rejectReturn,
}

export type OrderDecision = { action: OrderAction; id: string }

/**
 * What the response of a decision is allowed to change in the cache.
 *
 * A `200` answers with the order, so the row and the card get the status and the sum **the gateway
 * reported** — this is the one moment in the panel where a write may correct the cache. Everything
 * else on the row stays as the list reported it; the panel does not invent a `SHIPPED` because
 * `POST …/ship` succeeded: it shows what came back, and re-reads the panel when nothing came back.
 */
function patchOf(dto: OrderDto | undefined): OrderSummaryDto {
  if (!dto) return {}
  const patch: OrderSummaryDto = {}
  if (dto.status !== undefined) patch.status = dto.status
  if (dto.totalAmount !== undefined) patch.totalAmount = dto.totalAmount

  return patch
}

function patchListRow(queryClient: QueryClient, filters: OrderFilters, id: string, patch: OrderSummaryDto) {
  if (Object.keys(patch).length === 0) return
  queryClient.setQueryData<OrderPageDto | undefined>(orderKeys.list(filters), (cached) => {
    if (!cached || !Array.isArray(cached.content)) return cached

    return {
      ...cached,
      content: cached.content.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    }
  })
}

/**
 * Ship / confirm the return / reject the return — one mutation for three endpoints, because the
 * three differ only in the URL and the text, and all three answer the same question: what is this
 * order now.
 *
 * What it does to the cache, and in this order:
 *
 * 1. the row of the list the manager is looking at, patched with the status and the sum from the
 *    response — the queue moves under their eyes without a refetch;
 * 2. the card, replaced by the whole order the gateway sent back; **when the response carried no
 *    body** the card and the panel are re-read instead, because "confirmed" without an order is not
 *    a claim about the status;
 * 3. `scheduleReread` — the one-shot reread of the section in four seconds, which is also what the
 *    order service needs, since `RETURNED` and the money behind it are settled asynchronously.
 *
 * On error the panel is **re-read**, which is what the requirements ask for after a `409`: the
 * conflict means someone else moved this order, so the stale rows are not worth keeping. The error
 * itself is not swallowed here — the caller shows its text, chosen by the operation that was
 * attempted.
 *
 * There is deliberately no `onSuccess`/`onError` parameter: what happens to the cache is not a
 * choice of the caller, and a caller that only wanted to close a dialog would silently switch off
 * the re-read. A caller that wants to react passes per-call callbacks to `mutate(vars, { onSuccess })`
 * instead — those run in addition to the ones below.
 */
export function useOrderDecision(filters: OrderFilters) {
  const queryClient = useQueryClient()
  const scheduleReread = useDelayedReread(orderKeys.all)

  return useMutation<OrderDto | undefined, AppError, OrderDecision>({
    mutationFn: ({ action, id }) => actionOf[action](id),
    onSuccess: (order, { id }) => {
      const patch = patchOf(order)
      patchListRow(queryClient, filters, id, patch)
      if (order) {
        queryClient.setQueryData<OrderDto | undefined>(orderKeys.detail(id), order)
      } else {
        // A `200`/`204` with nothing in it confirms the attempt and says nothing about the order.
        void queryClient.invalidateQueries({ queryKey: orderKeys.all })
      }
      scheduleReread()
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: orderKeys.all })
    },
  })
}
