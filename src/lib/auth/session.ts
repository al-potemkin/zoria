import type Keycloak from 'keycloak-js'
import type { TokenSource } from '@/lib/api'

/**
 * What "signed in" means for this app (F6, AGENTS.md §7): the subject and the realm roles.
 * Nothing else is read from the token — name, email and address come from `user-service`.
 */
export type AuthUser = {
  /** `sub` from the token: which customer this is. Used to key cached server data. */
  id: string
  roles: string[]
}

/**
 * The part of `keycloak-js` this app touches. Types only — importing the class type adds
 * no runtime dependency, so the helpers below are unit-testable with a plain object.
 */
export type KeycloakLike = Pick<
  Keycloak,
  | 'authenticated'
  | 'subject'
  | 'realmAccess'
  | 'token'
  | 'init'
  | 'login'
  | 'register'
  | 'logout'
  | 'updateToken'
>

/** `null` when nobody is signed in, or when Keycloak claims a session with no subject. */
export function readUser(keycloak: KeycloakLike): AuthUser | null {
  if (!keycloak.authenticated) return null

  const id = keycloak.subject
  if (!id) return null

  return { id, roles: [...(keycloak.realmAccess?.roles ?? [])] }
}

/**
 * The seam `src/lib/api.ts` has been waiting for since F0.
 *
 * `get()` refreshes when the token is close to expiry (`updateToken(30)`, as
 * `docs/backend/authentication.md` prescribes) and **sends no header** when the refresh
 * fails: the request then goes out anonymously and a protected call answers `401`, which
 * the API client already turns into one refresh + one retry + a sign-in. Returning `null`
 * is also what keeps the public catalogue working with no token at all.
 *
 * The token string is handed to the caller for one header and never stored here.
 */
export function createTokenSource(keycloak: KeycloakLike): TokenSource {
  async function tokenAfterRefresh(minValidity: number): Promise<string | null> {
    if (!keycloak.authenticated) return null
    try {
      await keycloak.updateToken(minValidity)
    } catch {
      // Session expired and could not be renewed: behave as signed out.
      return null
    }
    return keycloak.token ?? null
  }

  return {
    get: () => tokenAfterRefresh(30),
    refresh: () => tokenAfterRefresh(-1),
  }
}
