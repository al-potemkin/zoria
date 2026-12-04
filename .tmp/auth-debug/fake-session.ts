/**
 * Debug-only stand-in for `@/lib/auth/keycloak`, aliased by `.tmp/vite.debug.config.ts`.
 * It reports a signed-in manager so the protected screens can be looked at in a real browser
 * without an IdP (Q19). Nothing here is part of the app: the alias exists only in the debug
 * config, which `npm run dev`, `build`, `test` and `e2e` never load.
 *
 * Who this is comes from `localStorage`: `debug-roles` (comma separated) and `debug-anonymous=1`.
 * The driver script sets them before the first paint.
 */
import type { TokenSource } from '@/lib/api'
import { setTokenSource } from '@/lib/api'
import type { AuthUser } from '@/lib/auth/session'

const list = (key: string): string[] =>
  (globalThis.localStorage?.getItem(key) ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '')

type Session = {
  start(): Promise<void>
  user(): AuthUser | null
  signIn(): Promise<void>
  signUp(): Promise<void>
  signOut(): Promise<void>
  onUserChange(listener: () => void): () => void
}

export function createAuthSession(): Session {
  const token: TokenSource = {
    get: async () => 'debug-token',
    refresh: async () => 'debug-token',
  }
  setTokenSource(token)

  const user = (): AuthUser | null => {
    if (globalThis.localStorage?.getItem('debug-anonymous') === '1') return null
    const roles = list('debug-roles')
    return { id: roles.length > 0 ? 'debug-manager' : 'debug-customer', roles }
  }

  return {
    start: () => Promise.resolve(),
    user,
    signIn: () => Promise.resolve(),
    signUp: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
    onUserChange: () => () => {},
  }
}
