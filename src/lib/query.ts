import { QueryClient } from '@tanstack/react-query'
import { AppError } from '@/lib/errors'

/**
 * TanStack Query holds all server state (cart is the only Zustand store).
 *
 * Defaults chosen for this storefront:
 * - `staleTime` 30 s — a route change must not re-hit the gateway for a page of products
 *   that was just shown, but prices should not go stale behind the user's eyes either.
 * - `refetchOnWindowFocus: false` — a silent refetch could change a price while the user
 *   is filling in the checkout form. Refreshes here are deliberate: cart lines are
 *   refreshed before submitting (F5/F7), and the order page polls while unpaid (F8).
 * - `refetchOnReconnect: true` — after going back online, stale views are re-fetched.
 * - Retry only what can succeed a second time (see `shouldRetry`); mutations never retry,
 *   because creating an order must stay a single, explicitly idempotency-keyed request.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: shouldRetry,
      },
      mutations: { retry: 0 },
    },
  })
}

/**
 * The backend answers `4xx` deterministically — repeating it changes nothing. `401` is
 * not retried here either: the API client already refreshed the token and retried once.
 * Network failures (`status === 0`) and `5xx` get one retry; the backend is eventually
 * consistent, so a `5xx` can genuinely resolve itself.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false
  if (error instanceof AppError) return error.status === 0 || error.status >= 500
  return true
}

export const queryClient = createQueryClient()
