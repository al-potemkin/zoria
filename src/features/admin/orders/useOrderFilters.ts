import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  defaultFilters,
  parseFilters,
  writeOrderFilters,
  type OrderFilters,
} from '@/features/admin/orders/filters'
import type { OrderStatusValue } from '@/features/orders/order-status'

/**
 * Reading and writing the list state of the orders panel through the URL — the same contract the
 * catalogue, the product list and the warehouse panel keep: a link can be pasted into a second
 * tab, the back button walks back through the filters, and a reload does not lose the queue
 * somebody was working through.
 *
 * Any change other than paging returns to page 1: a new status must not leave the manager on page
 * 4 of a list that now has three rows.
 */
export function useOrderFilters() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => parseFilters(searchParams), [searchParams])

  const update = useCallback(
    (patch: Partial<OrderFilters>) => {
      const next: OrderFilters = { ...filters, ...patch }
      if (!('page' in patch)) next.page = defaultFilters.page
      setSearchParams(writeOrderFilters(next))
    },
    [filters, setSearchParams],
  )

  const setFilter = useCallback(
    (status: OrderStatusValue | undefined) => update({ status }),
    [update],
  )

  /** Whether the return queue is on screen — the same state as the status choice, not a second one. */
  const isReturnsQueue = filters.status === 'RETURN_REQUESTED'

  const toggleReturnsQueue = useCallback(
    () => update({ status: isReturnsQueue ? undefined : 'RETURN_REQUESTED' }),
    [isReturnsQueue, update],
  )

  return { filters, update, setFilter, isReturnsQueue, toggleReturnsQueue }
}
