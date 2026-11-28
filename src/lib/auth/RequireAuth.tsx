import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Page } from '@/components/layout/Page'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * Guard for `/checkout`, `/orders/:id` and `/account` (F6).
 *
 * Sign-out is not an error page: the customer is sent to Keycloak's own login and comes
 * back to this address (the cart lives in `localStorage`, so the round trip is invisible).
 * The wait for the silent check is bounded by `keycloak.ts`; a sign-in that cannot start
 * says so and offers a retry instead of failing in silence.
 *
 * Hiding UI is not security — the gateway enforces access on every call (AGENTS.md §7).
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, configured, user, failed, signIn } = useAuth()
  const kicked = useRef(false)

  useEffect(() => {
    if (kicked.current || status !== 'ready' || user || !configured) return
    kicked.current = true
    signIn()
  }, [status, user, configured, signIn])

  if (user) return <>{children}</>

  if (status === 'checking') {
    return (
      <Page>
        <p role="status" className="text-muted">
          {strings.auth.checking}
        </p>
        <Skeleton className="mt-6 h-8 w-2/3" />
        <Skeleton className="mt-3 h-8 w-1/3" />
      </Page>
    )
  }

  if (!configured || failed) {
    return (
      <Page>
        <div role="alert" className="max-w-prose">
          <h1 className="text-3xl">{strings.auth.unavailableTitle}</h1>
          <p className="mt-3 text-muted">
            {configured ? strings.auth.unavailableHint : strings.auth.unavailable}
          </p>
          {configured ? (
            <Button
              variant="secondary"
              className="mt-6 px-4"
              onClick={() => {
                kicked.current = false
                signIn()
              }}
            >
              {strings.auth.retry}
            </Button>
          ) : null}
        </div>
      </Page>
    )
  }

  return (
    <Page>
      <p role="status" className="text-muted">
        {strings.auth.redirecting}
      </p>
    </Page>
  )
}
