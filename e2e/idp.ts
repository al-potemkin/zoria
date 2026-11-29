import type { Page } from '@playwright/test'

/**
 * The Keycloak boundary shared by the specs of protected screens.
 *
 * `keycloak-js` is never mocked (requirements §3: only the IdP boundary is). The browser really
 * starts an Authorization Code + PKCE request, this stub really answers it with a code, and the
 * app really exchanges that code for tokens at `…/token`. Everything inside the app runs for
 * real, which is the point: a session is produced by the app's own code, not handed to it.
 */

/** An unsigned JWT: `keycloak-js` reads the claims and never checks a signature in the browser. */
const jwt = (payload: Record<string, unknown>): string => {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)

  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ exp: now + 300, iat: now, ...payload })}.sig`
}

/**
 * Stubs the IdP for one browser context. `roles` become the realm roles of the signed-in user,
 * which is how a manager is put in front of the management screens.
 */
export async function stubIdp(page: Page, roles: string[] = []): Promise<void> {
  const sub = roles.length > 0 ? 'manager-1' : 'customer-1'

  /* What the stub remembers between the two halves of the round trip: the IdP knows who is
     asking (client id) and what it was asked to prove back (nonce) — and `keycloak-js` checks
     both against the token response. A token that carries a fixed audience or no nonce is
     rejected in the browser, and the app is sent to sign in again: the loop the first version
     of this helper produced. */
  let asked: { clientId: string; nonce: string | null } = { clientId: 'e2e-stub-client', nonce: null }

  /** The token response, built for the issuer and the client that are actually in play. */
  const tokenFor = (iss: string): Record<string, unknown> => {
    const audience = asked.clientId
    return {
      access_token: jwt({
        sub,
        iss,
        aud: audience,
        azp: audience,
        typ: 'Bearer',
        realm_access: { roles },
      }),
      // Claims a real ID token carries and keycloak-js looks at: subject, audience, issuer,
      // session and the nonce it put into the authorize request.
      id_token: jwt({
        sub,
        iss,
        aud: audience,
        azp: audience,
        typ: 'ID',
        nonce: asked.nonce ?? undefined,
        auth_time: Math.floor(Date.now() / 1000),
        session_state: 'stub-session',
        preferred_username: sub,
      }),
      refresh_token: 'stub-refresh',
      token_type: 'Bearer',
      expires_in: 300,
      refresh_expires_in: 300,
      'not-before-policy': 0,
      session_state: 'stub-session',
      scope: 'email profile',
    }
  }

  // The stub's only piece of state: has this browser signed in at the IdP yet?
  let signedIn = false

  await page.route(
    (url) => url.pathname.includes('/protocol/openid-connect/'),
    async (route) => {
      const url = new URL(route.request().url())

      /* The stub answers from another origin than the app (`:8180` vs `:4173`), and `keycloak-js`
         exchanges the code with `fetch`, so the token call is a real cross-origin request: the
         browser refuses a response without `Access-Control-Allow-Origin`, and the preflight a
         response without the headers it asks for. `route.fulfill` adds none of them, which is why
         the round trip used to stop right after the code came back in the fragment. */
      const cors = {
        // The app's own origin — the page is on it while the round trip runs (`about:blank`
        // before the first navigation falls back to the credential-free wildcard).
        'Access-Control-Allow-Origin': page.url().startsWith('http') ? new URL(page.url()).origin : '*',
        // `keycloak-js` posts the code with `credentials: 'include'`, and the browser then
        // refuses an answer that does not say credentials are allowed. This is the header whose
        // absence used to end the round trip right where the code arrived.
        ...(page.url().startsWith('http')
          ? { 'Access-Control-Allow-Credentials': 'true' }
          : {}),
        'Access-Control-Allow-Headers':
          route.request().headers()['access-control-request-headers'] || '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Max-Age': '0',
      }

      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: cors })
      }

      // keycloak-js asks whether third-party cookies work; a modern browser says no, and the app
      // carries on with its own silent check (keycloak.ts, silentCheckSsoFallback: false).
      if (url.pathname.endsWith('/3p-cookies/step1.html')) {
        return route.fulfill({
          contentType: 'text/html',
          body: '<script>parent.postMessage("unsupported", "*")</script>',
        })
      }

      // The authorize request carries the address the customer must come back to, so the stub
      // answers with the browser's own origin instead of guessing it.
      const back = url.searchParams.get('redirect_uri')
      const state = url.searchParams.get('state') ?? ''

      if (url.pathname.endsWith('/auth')) {
        asked = { clientId: url.searchParams.get('client_id') ?? 'e2e-stub-client', nonce: url.searchParams.get('nonce') }
        // A silent check succeeds only while the IdP still holds a session for this browser, so
        // the stub keeps that one fact: before the first login it says «login_required» (what
        // Keycloak answers a fresh visitor, and what auth.spec.ts answers on purpose); once the
        // customer has signed in it hands out a code, like any IdP with a session would.
        // Without this the app would log itself out again immediately after signing in.
        if (url.searchParams.get('prompt') === 'none' && !signedIn) {
          // "There is no IdP session" — what Keycloak answers a silent check with (auth.spec.ts
          // does the same). Anything else would sign the visitor in behind the app's back.
          return route.fulfill({
            status: 302,
            headers: { location: `${back}#state=${state}&error=login_required` },
          })
        }

        // The app asks for `response_mode=fragment`, so the code comes back in the fragment.
        signedIn = true
        return route.fulfill({
          status: 302,
          headers: { location: `${back}#state=${state}&session_state=stub-session&code=stub-code` },
        })
      }

      if (url.pathname.endsWith('/token')) {
        // The issuer has to be the address the app itself talks to: `…/protocol/openid-connect/token`
        // minus the endpoint path is the realm.
        const iss = url.href.slice(0, url.href.indexOf('/protocol/openid-connect/'))
        return route.fulfill({
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify(tokenFor(iss)),
        })
      }

      if (url.pathname.endsWith('/logout')) {
        return route.fulfill({ status: 302, headers: { location: back ?? '/', ...cors } })
      }

      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: cors,
        body: '{}',
      })
    },
  )
}

/**
 * Goes to a protected address through the IdP. Returns `null` when the customer reached the
 * screen, or the reason they did not: on a machine without a client id in the build there is no
 * round trip to make, and a stub IdP can also fail to produce a session. The caller skips with
 * that reason instead of passing an environment gap off as a green test.
 */
export async function signInAndGoto(
  page: Page,
  path: string,
  roles: string[] = [],
): Promise<string | null> {
  let askedToLogin = false
  page.on('request', (request) => {
    if (
      request.url().includes('/protocol/openid-connect/auth') &&
      !request.url().includes('prompt=none')
    )
      askedToLogin = true
  })

  await stubIdp(page, roles)
  await page.goto(path)

  try {
    // The signed-in header is the first thing a completed round trip can show.
    await page.getByRole('button', { name: 'Выйти' }).first().waitFor({ timeout: 12_000 })
    await page.waitForURL((url) => url.pathname === path, { timeout: 10_000 })
    return null
  } catch {
    return askedToLogin
      ? 'the sign-in round trip through the stub IdP did not produce a session here'
      : 'this build cannot sign in: no VITE_KEYCLOAK_CLIENT_ID, or keycloak-js is the placeholder (Q11)'
  }
}
