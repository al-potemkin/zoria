import Keycloak from 'keycloak-js'
import { setTokenSource } from '@/lib/api'
import type { AuthConfig } from '@/lib/auth/config'
import { createTokenSource, readUser, type AuthUser } from '@/lib/auth/session'

/**
 * The only file that imports `keycloak-js` (F6). Everything else in the app talks to
 * `AuthSession` / `useAuth()`, so the IdP stays one replaceable module and the tests can
 * pass a fake session instead of the real library.
 */
export type AuthSession = {
  /** Runs `init` once and resolves when the app may decide about protected routes. */
  start(): Promise<void>
  user(): AuthUser | null
  /** `redirectUri` is absolute: Keycloak returns the customer to the page they came from. */
  signIn(redirectUri: string): Promise<void>
  signUp(redirectUri: string): Promise<void>
  signOut(): Promise<void>
  /** Called whenever the session may have changed (login, logout, failed refresh). */
  onUserChange(listener: () => void): () => void
}

/** Served from `public/`, so it is same-origin and an allowed redirect URI. */
const silentSsoPath = '/silent-check-sso.html'

/**
 * How long the app waits for Keycloak on load. `check-sso` resolves only when the silent
 * iframe reports back, and an unreachable IdP never reports back: without this bound the
 * storefront would hang on a protected route instead of continuing anonymously — the
 * catalogue must work with Keycloak down (AGENTS.md §6).
 */
const initTimeoutMs = 4_000

export function createAuthSession(config: AuthConfig): AuthSession {
  const keycloak = new Keycloak({
    url: config.url,
    realm: config.realm,
    clientId: config.clientId,
  })
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }

  // Keycloak cleared or lost the session (logout in another tab, refresh that failed):
  // stop pretending the customer is signed in. `src/lib/api.ts` reacts to the `401`.
  keycloak.onAuthSuccess = notify
  keycloak.onAuthLogout = notify
  keycloak.onAuthRefreshError = notify
  keycloak.onAuthError = notify

  setTokenSource(createTokenSource(keycloak))

  let started: Promise<void> | null = null

  function start(): Promise<void> {
    started ??= (async () => {
      const initialised = keycloak.init({
        // Never force a login: the shop is browsable and the cart fillable anonymously.
        onLoad: 'check-sso',
        pkceMethod: 'S256',
        silentCheckSsoRedirectUri: `${window.location.origin}${silentSsoPath}`,
        // Without this, a browser that blocks third-party cookies makes keycloak-js give up
        // on the silent check and redirect the customer to Keycloak with `prompt=none`.
        silentCheckSsoFallback: false,
        // Session-change polling is a permanent hidden iframe on the IdP. Refresh failures
        // and `401` already cover a session that died, so the iframe buys nothing here.
        checkLoginIframe: false,
      })

      // A late answer is still an answer: the timeout above must not lose a slow sign-in.
      void initialised.then(notify, notify)

      await withTimeout(initialised, initTimeoutMs)
    })().catch(() => {
      // Unreachable or misconfigured IdP: continue as signed out.
      notify()
    })

    return started
  }

  async function signIn(redirectUri: string): Promise<void> {
    await keycloak.login({ redirectUri })
  }

  async function signUp(redirectUri: string): Promise<void> {
    await keycloak.register({ redirectUri })
  }

  async function signOut(): Promise<void> {
    await keycloak.logout({ redirectUri: `${window.location.origin}/` })
    notify()
  }

  return {
    start,
    user: () => readUser(keycloak),
    signIn,
    signUp,
    signOut,
    onUserChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** Rejects after `ms`; the underlying promise keeps running (see the comment in `start`). */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Keycloak did not answer within ${ms} ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}
