import fs from 'node:fs'
const edit = (p, pairs) => {
  let t = fs.readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1
    if (n !== 1) throw new Error(`${p}: match ${n} for ${JSON.stringify(a.slice(0, 60))}`)
    t = t.split(a).join(b)
  }
  fs.writeFileSync(p, t)
  console.log('edited', p)
}

edit('src/features/orders/queries.ts', [
  [`import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'`,
   `import { useRef } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'`],
  [`export function useOrderHistory(page: number) {
  return useQuery({
    queryKey: orderKeys.page(page, historySize),
    queryFn: ({ signal }) => fetchOrders(page, historySize, signal).then(toOrderListView),
  })
}`,
   `export function useOrderHistory(page: number) {
  return useQuery({
    queryKey: orderKeys.page(page, historySize),
    queryFn: ({ signal }) => fetchOrders(page, historySize, signal).then(toOrderListView),
  })
}

/**
 * The same history, asked one page at a time as the customer reaches the bottom of the list
 * (owner request, 2026-12-04: «убери кнопки Далее/Назад и сделай бесконечную прокрутку»).
 *
 * `useInfiniteQuery` rather than a page counter in the component: the pages stay separate cache
 * entries (`{page, size}` as the key), so coming back to the cabinet does not re-fetch what has
 * already been read, and a status change on any of them is one invalidation of `orderKeys.list()`
 * — the same shared key the order page writes to. The next page is asked for by the list itself
 * when its last rows come into view (`OrderHistory`), which is the only place that knows the
 * customer is still reading.
 *
 * `page` is 0-based and `getNextPageParam` stops at `totalPages`, which is the gateway's number,
 * never ours. It comes back as \`null\` for a gateway that has no idea how many pages there are:
 * then there is no next page to promise, and the first page is what the customer sees.
 */
export function useOrderHistoryPages() {
  return useInfiniteQuery({
    queryKey: [...orderKeys.list(), { size: historySize, infinite: true }] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      fetchOrders(pageParam, historySize, signal).then(toOrderListView),
    getNextPageParam: (lastPage) => {
      const next = lastPage.page + 1
      return lastPage.totalPages !== null && next < lastPage.totalPages ? next : undefined
    },
  })
}`],
])
