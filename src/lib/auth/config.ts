/**
 * Public configuration for the sign-in flow (F6).
 *
 * Nothing here is a secret: this is a public browser client (Authorization Code + PKCE),
 * so its id and the IdP address are build-time values, exactly like the gateway URL
 * (AGENTS.md §3). `docs/backend/authentication.md` keeps the real client id out of the
 * repository — it comes from the owner's `.env.local`.
 */

/** Dev defaults from `docs/backend/authentication.md`; overridable by env for a deploy. */
const defaultUrl = 'http://localhost:8180'
const defaultRealm = 'ecommerce'

export type AuthConfig = {
  /** Keycloak origin, no trailing slash. */
  url: string
  realm: string
  clientId: string
}

function fromEnv(value: string | undefined, fallback: string): string {
  const trimmed = (value ?? '').trim()
  return trimmed === '' ? fallback : trimmed
}

/**
 * `null` when there is no client id: without it there is nothing to sign in to, and
 * guessing one would send customers to a client that rejects them. The app keeps working
 * anonymously and says «Вход сейчас недоступен» when sign-in is actually requested.
 */
export function authConfig(): AuthConfig | null {
  const clientId = (import.meta.env.VITE_KEYCLOAK_CLIENT_ID ?? '').trim()
  if (clientId === '') return null

  return {
    url: fromEnv(import.meta.env.VITE_KEYCLOAK_URL, defaultUrl).replace(/\/+$/, ''),
    realm: fromEnv(import.meta.env.VITE_KEYCLOAK_REALM, defaultRealm),
    clientId,
  }
}
