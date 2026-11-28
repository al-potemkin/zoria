import { expect, test, type Page } from '@playwright/test'

/**
 * F6 E2E: sign-in against a **stubbed Keycloak** (requirements §3: "sign-in is stubbed at
 * the Keycloak boundary — do not automate the real Keycloak UI"). The dev browser client is
 * registered for `http://localhost:5173`, while Playwright previews on `:4173`, so a real
 * IdP round trip is not available to these tests — and must not be invented here.
 *
 * What is asserted is what this app is responsible for: an anonymous visitor is never pushed
 * into a login, the protected page stays hidden, the cart survives the hop, and the request
 * the app produces is a real Authorization Code + PKCE request that promises to come back to
 * the page the customer was on. Everything that needs a live IdP (a token coming back, roles
 * inside it) is covered by the unit tests with a mocked Keycloak object.
 *
 * Whether sign-in can start at all depends on `VITE_KEYCLOAK_CLIENT_ID` in the owner's
 * `.env.local` — a file these tests never read. So the two worlds are covered by a pair of
 * tests each: with a client id the requests below are asserted; without one the tests that
 * need it skip, and the app must instead say, in one line, that sign-in is unavailable.
 */

type Stub = {
  /** Authorize / registration requests the app produced, in order. */
  authorize: URL[]
  /** Silent (`prompt=none`) checks the app made on load. */
  silentChecks: number
  /** Every request the app made to a Keycloak-shaped path. */
  seen: string[]
}

async function stubKeycloak(page: Page): Promise<Stub> {
  const stub: Stub = { authorize: [], silentChecks: 0, seen: [] }
  const origin = await page.evaluate(() => window.location.origin)

  await page.route((url) => url.pathname.includes('/protocol/openid-connect/'), async (route) => {
    const url = new URL(route.request().url())
    stub.seen.push(url.pathname)

    // keycloak-js asks the IdP whether third-party cookies work. Answering "no" is what a
    // modern browser does; the app keeps its silent check anyway (the fallback is disabled).
    if (url.pathname.endsWith('/3p-cookies/step1.html')) {
      return route.fulfill({
        contentType: 'text/html',
        body: '<script>parent.postMessage("unsupported", "*")</script>',
      })
    }

    if (url.pathname.endsWith('/auth')) {
      const state = url.searchParams.get('state') ?? ''

      if (url.searchParams.get('prompt') === 'none') {
        // "There is no IdP session" — exactly Keycloak's answer to `prompt=none`. The app
        // has to take it quietly and leave the visitor anonymous.
        stub.silentChecks += 1
        return route.fulfill({
          status: 302,
          headers: {
            location: `${origin}/silent-check-sso.html#state=${state}&error=login_required`,
          },
        })
      }

      stub.authorize.push(url)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Keycloak stub</title><body>Sign-in</body>',
      })
    }

    if (url.pathname.endsWith('/registrations')) {
      stub.authorize.push(url)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Keycloak stub</title><body>Register</body>',
      })
    }

    return route.fulfill({ status: 400, json: { error: 'not-used-in-tests' } })
  })

  return stub
}

/** One product is enough: this spec is about sessions, not about the catalogue. */
async function mockGateway(page: Page): Promise<void> {
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url())

    if (url.pathname === '/api/products') {
      return route.fulfill({
        json: {
          content: [
            {
              id: 'p-1',
              name: 'Écharde',
              brand: 'Maison Zoria',
              gender: 'UNISEX',
              mainImage: null,
              minPrice: 3400,
              volumes: [50],
              inStock: true,
            },
          ],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        },
      })
    }

    if (url.pathname === '/api/products/filters') {
      return route.fulfill({
        json: {
          brands: [{ value: 'Maison Zoria', count: 1 }],
          genders: [{ value: 'UNISEX', count: 1 }],
          scents: [{ value: 'WOODY', count: 1 }],
          volumes: [{ value: 50, count: 1 }],
          price: { min: 3400, max: 3400 },
          inStockCount: 1,
        },
      })
    }

    return route.fulfill({ json: { detail: 'not used in this spec', status: 404 } })
  })
}

/**
 * The sign-in request, or `null` when the app could not start one — which happens only when
 * the build carries no client id. Tests that need a real request skip in that case instead
 * of pretending.
 */
async function authorizeRequest(stub: Stub): Promise<URL | null> {
  try {
    await expect.poll(() => stub.authorize.length, { timeout: 6_000 }).toBeGreaterThan(0)
  } catch {
    return null
  }
  return stub.authorize[0] ?? null
}

const noClientId = 'no VITE_KEYCLOAK_CLIENT_ID in this build, so no sign-in request exists'
const hasClientId = 'this build carries a client id, so sign-in starts instead'

const redirectPathOf = (url: URL): string =>
  new URL(url.searchParams.get('redirect_uri') ?? '').pathname

const unavailable = 'Вход сейчас недоступен. Попробуйте ещё раз позже.'
const banner = (page: Page) => page.getByRole('banner')
const button = (page: Page, name: string) => banner(page).getByRole('button', { name, exact: true })
/** The tile's accessible name is "brand name" — see `ProductTile`. */
const tile = (page: Page) => page.getByRole('link', { name: 'Maison Zoria Écharde' })

/** The cart as the store persists it: one line, two items of the same SKU. */
async function seedCart(page: Page): Promise<void> {
  await page.evaluate(() =>
    localStorage.setItem(
      'zoria.cart',
      JSON.stringify({
        state: {
          lines: [
            {
              sku: 'p-1-50',
              productId: 'p-1',
              quantity: 2,
              name: 'Écharde',
              brand: 'Maison Zoria',
              volumeMl: 50,
              price: 3400,
              image: null,
            },
          ],
        },
        version: 1,
      }),
    ),
  )
}

test.describe('authentication', () => {
  test('never forces an anonymous visitor into a login', async ({ page }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/catalogue')

    await expect(tile(page)).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/catalogue')
    // Browsing may check for an existing session, but nothing may send the visitor away.
    expect(stub.authorize).toHaveLength(0)

    await page.goto('/cart')
    await expect(page.getByRole('heading', { level: 1, name: 'Корзина' })).toBeVisible()
    expect(stub.authorize).toHaveLength(0)
  })

  test('offers «Войти» and «Регистрация», and no cabinet, to an anonymous visitor', async ({
    page,
  }) => {
    await mockGateway(page)
    await stubKeycloak(page)

    await page.goto('/')

    await expect(button(page, 'Войти')).toBeVisible()
    await expect(button(page, 'Регистрация')).toBeVisible()
    // «Кабинет» and «Выйти» appear only once there is a session; the footer quick link is
    // «Кабинет» too, so the check is scoped to the header on purpose.
    await expect(banner(page).getByRole('link', { name: 'Кабинет' })).toHaveCount(0)
    await expect(button(page, 'Выйти')).toHaveCount(0)
  })

  test('asks for a code with PKCE and promises to come back to the same page', async ({
    page,
  }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/cart')
    await button(page, 'Войти').click()

    const authorize = await authorizeRequest(stub)
    test.skip(authorize === null, noClientId)
    if (!authorize) return

    expect(authorize.pathname).toContain('/protocol/openid-connect/auth')
    expect(authorize.searchParams.get('response_type')).toBe('code')
    expect(authorize.searchParams.get('client_id')).toBeTruthy()
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256')
    expect(authorize.searchParams.get('state')).toBeTruthy()
    expect(authorize.searchParams.get('scope') ?? '').toContain('openid')
    expect(redirectPathOf(authorize)).toBe('/cart')
  })

  test('«Регистрация» opens the sign-up page of the IdP', async ({ page }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/')
    await button(page, 'Регистрация').click()

    const authorize = await authorizeRequest(stub)
    test.skip(authorize === null, noClientId)
    if (!authorize) return

    expect(authorize.pathname).toContain('/protocol/openid-connect/registrations')
    expect(redirectPathOf(authorize)).toBe('/')
  })

  test('looks for an existing session on load without leaving the page', async ({ page }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/catalogue')
    await expect(tile(page)).toBeVisible()

    try {
      await expect.poll(() => stub.silentChecks, { timeout: 6_000 }).toBeGreaterThan(0)
    } catch {
      test.skip(true, noClientId)
      return
    }

    // Silent means silent: the customer stays on the page, and no hidden iframe is left
    // behind (`checkLoginIframe: false`, and the silent one is removed once it has answered).
    expect(new URL(page.url()).pathname).toBe('/catalogue')
    await expect.poll(() => page.frames().length).toBe(1)
  })

  test('keeps the cabinet from an anonymous visitor', async ({ page }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/account')

    // Whatever sign-in does, the page behind the guard never renders.
    await expect(page.getByRole('heading', { level: 1, name: 'Кабинет' })).toHaveCount(0)

    const authorize = await authorizeRequest(stub)
    test.skip(authorize === null, noClientId)
    if (!authorize) return

    expect(redirectPathOf(authorize)).toBe('/account')
  })

  test('keeps the cart through a sign-in attempt', async ({ page }) => {
    await mockGateway(page)
    // Intercepted so the guard can send the customer toward sign-in; the assertions here are
    // about the cart, not about the request.
    await stubKeycloak(page)

    await page.goto('/cart')
    await seedCart(page)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Корзина' })).toBeVisible()
    await expect(page.getByText('Écharde')).toBeVisible()

    // A protected route pulls the customer toward sign-in: none of the cart may be lost.
    // No waiting here — whether sign-in starts depends on the build, and the cart must
    // survive in both cases; going back to /cart gives any auth work time to have run.
    await page.goto('/checkout')
    expect(await page.evaluate(() => localStorage.getItem('zoria.cart'))).toContain('p-1-50')

    await page.goto('/cart')
    await expect(page.getByText('Écharde')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('zoria.cart'))).toContain('p-1-50')
  })

  test('says sign-in is unavailable rather than hanging when no client id is configured', async ({
    page,
  }) => {
    await mockGateway(page)
    const stub = await stubKeycloak(page)

    await page.goto('/cart')
    await button(page, 'Войти').click()

    // The line is transient, so it is caught while it is still on screen; in a build that
    // carries a client id nothing is shown and this simply reports false.
    const shown = await page
      .getByText(unavailable)
      .waitFor({ state: 'visible', timeout: 2_000 })
      .then(() => true)
      .catch(() => false)

    const authorize = await authorizeRequest(stub)
    test.skip(authorize !== null, hasClientId)

    expect(shown).toBe(true)
    expect(stub.seen).toHaveLength(0)

    // It arrives from the bottom edge, says its piece and leaves the same way: a transient
    // refusal must not sit on top of the shop until the customer reloads.
    await expect(page.getByText(unavailable)).toBeHidden({ timeout: 6_000 })
  })
})
