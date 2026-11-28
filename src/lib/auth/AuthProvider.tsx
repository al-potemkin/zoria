import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { authConfig } from '@/lib/auth/config'
import { AuthContext, type AuthStatus, type AuthValue } from '@/lib/auth/context'
import { createAuthSession, type AuthSession } from '@/lib/auth/keycloak'
import type { AuthUser } from '@/lib/auth/session'
import { queryClient } from '@/lib/query'
import { strings } from '@/lib/strings'

/**
 * The signed-in customer (F6). The token never leaves `keycloak-js`: this provider keeps
 * `AuthUser` (`sub` + realm roles) only, and gives the API client a `TokenSource` that
 * reads the token per request.
 *
 * Children render immediately — the shop is open to anonymous visitors, so a silent SSO
 * check must not blank the catalogue. Only `RequireAuth` waits for `status`.
 */
export function AuthProvider({
  children,
  session = defaultSession(),
}: {
  children: ReactNode
  /** Replaced by tests with a fake; in the app it comes from the environment. */
  session?: AuthSession | null
}) {
  const location = useLocation()
  const [status, setStatus] = useState<AuthStatus>(session ? 'checking' : 'ready')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [failedPath, setFailedPath] = useState<string | null>(null)
  const lastUserId = useRef<string | null>(null)

  /** Cached server data belongs to one customer: another's order history must not show. */
  const syncUser = useCallback((): void => {
    const next = session?.user() ?? null
    if (next?.id !== lastUserId.current) {
      lastUserId.current = next?.id ?? null
      queryClient.clear()
    }
    setUser(next)
  }, [session])

  useEffect(() => {
    if (!session) return

    let alive = true
    const unsubscribe = session.onUserChange(() => {
      if (alive) syncUser()
    })
    // `start()` never rejects: an unreachable IdP means "signed out", not a broken page.
    void session.start().then(() => {
      if (!alive) return
      syncUser()
      setStatus('ready')
    })

    return () => {
      alive = false
      unsubscribe()
    }
  }, [session, syncUser])

  /**
   * Which page could not start a sign-in. Comparing it with the live location is what
   * dismisses the notice: moving around the shop clears it without a second render.
   */
  const failed = failedPath === location.pathname
  const page = `${location.pathname}${location.search}`

  const open = useCallback(
    (start: (redirectUri: string) => Promise<void>, returnTo: string): void => {
      setFailedPath(null)
      // The call navigates to Keycloak; it only rejects when the browser cannot start it.
      void start(sameOriginUrl(returnTo)).catch(() => setFailedPath(location.pathname))
    },
    [location.pathname],
  )

  const signIn = useCallback(
    (returnTo = page): void => {
      if (!session) {
        // No client id configured: say so instead of a button that does nothing.
        setFailedPath(location.pathname)
        return
      }
      open(session.signIn, returnTo)
    },
    [open, page, session, location.pathname],
  )

  const signUp = useCallback(
    (returnTo = page): void => {
      if (!session) {
        setFailedPath(location.pathname)
        return
      }
      open(session.signUp, returnTo)
    },
    [open, page, session, location.pathname],
  )

  const signOut = useCallback((): void => {
    if (!session) return
    // `logout()` navigates away. If it cannot, the local view is cleared anyway.
    void session.signOut().catch(() => {
      lastUserId.current = null
      setUser(null)
      queryClient.clear()
    })
  }, [session])

  const value = useMemo<AuthValue>(
    () => ({
      status,
      configured: session !== null,
      user,
      roles: user?.roles ?? [],
      failed,
      signIn,
      signUp,
      signOut,
    }),
    [status, session, user, failed, signIn, signUp, signOut],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}

      {failed ? (
        <p
          role="status"
          className="fixed inset-x-0 bottom-0 z-30 bg-ink px-5 py-3 text-center text-sm text-ivory"
        >
          {strings.auth.unavailable}
        </p>
      ) : null}
    </AuthContext.Provider>
  )
}

/**
 * One session per page load: `keycloak-js` must not be initialised twice (React StrictMode
 * mounts effects twice in dev), and the sign-in redirect must survive a re-render.
 */
let shared: AuthSession | null | undefined

function defaultSession(): AuthSession | null {
  if (shared === undefined) {
    const config = authConfig()
    shared = config ? createAuthSession(config) : null
  }
  return shared
}

/** Keycloak needs an absolute URI; only this app's own origin is ever offered back. */
function sameOriginUrl(returnTo: string): string {
  const url = new URL(returnTo, window.location.origin)
  return url.origin === window.location.origin ? url.toString() : `${window.location.origin}/`
}
