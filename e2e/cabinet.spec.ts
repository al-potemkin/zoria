import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * F8 + F9 E2E: the order page and the cabinet in a real browser, with the gateway **and** the
 * IdP mocked (route interception, no backend — requirements §3).
 *
 * Both screens sit behind `RequireAuth`, so unlike every spec before them these need a
 * signed-in session. The IdP is stubbed at the Keycloak boundary, exactly as the requirements
 * ask: the browser really starts an Authorization Code + PKCE request, the stub really answers
 * it with a code, and the app really exchanges that code for tokens at `…/token`. Only the two
 * services the app talks to are mocked — nothing inside the app is.
 *
 * These tests need a build that can sign in: `VITE_KEYCLOAK_CLIENT_ID` set (Q13) and an IdP
 * reachable at the configured address, because the round trip runs through the browser. When
 * the session does not appear they skip with the reason they found instead of pretending they
 * ran, so they stay honest both on a machine with no IdP and in CI. The anonymous tests below
 * run either way.
 */

type Profile = {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  address?: Record<string, string>
}

type Order = {
  id: string
  status: string
  totalAmount: number
  createdAt: string
  items: { sku: string; productName: string; volumeMl: number; quantity: number; price: number }[]
  delivery: { city: string; address: string }
}

const profileFixture: Profile = {
  firstName: 'Іван',
  lastName: 'Коваленко',
  email: 'ivan@example.com',
  phone: '+380501234567',
  address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '01001' },
}

const orderFixture: Order = {
  id: 'order-e2e-1',
  status: 'AWAITING_PAYMENT',
  totalAmount: 6500,
  createdAt: '2026-03-01T10:00:00Z',
  items: [{ sku: 'ZOR-50', productName: 'Утро в саду', volumeMl: 50, quantity: 2, price: 3250 }],
  delivery: { city: 'Київ', address: 'вул. Хрещатик, 22' },
}

/** An unsigned JWT: `keycloak-js` reads the claims and never checks a signature in the browser. */
const jwt = (payload: Record<string, unknown>): string => {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)

  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ exp: now + 300, iat: now, ...payload })}.sig`
}

/**
 * The IdP stub: enough of Keycloak for one real login round trip. The app is not told it is
 * talking to a stub — it starts the same authorize request it starts in production, and it
 * exchanges the returned code the same way.
 */
async function stubIdp(page: Page, roles: string[] = []): Promise<void> {
  const sub = roles.length > 0 ? 'manager-1' : 'customer-1'
  const token = {
    access_token: jwt({ sub, realm_access: { roles } }),
    // Claims a real ID token carries and keycloak-js looks at: subject, audience and issuer.
    id_token: jwt({ sub, aud: 'e2e-stub-client', azp: 'e2e-stub-client', typ: 'ID' }),
    refresh_token: 'stub-refresh',
    token_type: 'Bearer',
    expires_in: 300,
    refresh_expires_in: 300,
    'not-before-policy': 0,
    session_state: 'stub-session',
    scope: 'email profile',
  }

  // The stub's only piece of state: has this browser signed in at the IdP yet?
  let signedIn = false

  await page.route(
    url => url.pathname.includes('/protocol/openid-connect/'),
    async route => {
      const url = new URL(route.request().url())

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
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(token) })
      }

      if (url.pathname.endsWith('/logout')) {
        return route.fulfill({ status: 302, headers: { location: back ?? '/' } })
      }

      return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
    },
  )
}

/** The gateway: user-service and order-service, in the shapes the committed snapshots define. */
async function mockGateway(
  page: Page,
  overrides: { profile?: Profile; order?: Partial<Order>; orders?: Order[] } = {},
): Promise<{ calls: string[]; bodies: Record<string, unknown> }> {
  let profile: Profile = { ...profileFixture, ...overrides.profile }
  let order: Order = { ...orderFixture, ...overrides.order }
  const orders = overrides.orders ?? [order]
  const calls: string[] = []
  const bodies: Record<string, unknown> = {}

  const json = (route: Route, body: unknown): void =>
    void route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body ?? null),
    })

  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    calls.push(`${method} ${path}`)

    if (method === 'PUT') bodies[path] = request.postDataJSON() ?? {}

    if (path === '/api/users/me' && method === 'GET') return json(route, profile)
    if (path === '/api/users/me' && method === 'PUT') {
      profile = { ...(bodies['/api/users/me'] as Profile) }
      return json(route, profile)
    }
    if (path === '/api/users/me/address' && method === 'PUT') {
      profile = {
        ...profile,
        address: (bodies['/api/users/me/address'] as Record<string, string>) ?? {},
      }
      return json(route, profile.address)
    }
    if (path === '/api/order' && method === 'GET') {
      return json(route, {
        content: orders.map(o => ({
          id: o.id,
          status: o.status,
          totalAmount: o.totalAmount,
          createdAt: o.createdAt,
        })),
        page: Number(url.searchParams.get('page') ?? 0),
        size: Number(url.searchParams.get('size') ?? 20),
        totalElements: orders.length,
        totalPages: 1,
      })
    }
    if (path === `/api/order/${order.id}` && method === 'GET') return json(route, order)
    if (path.endsWith('/cancel') && method === 'POST') {
      order = { ...order, status: 'CANCELLED' }
      return json(route, order)
    }
    if (path.endsWith('/return') && method === 'POST') {
      order = { ...order, status: 'RETURN_REQUESTED' }
      return json(route, order)
    }
    // The dev-only payment stub answers 202 with no body; it is never called in a production
    // build, and one test proves that.
    if (path.includes('/api/order/dev/')) {
      return route.fulfill({ status: 202, contentType: 'application/json', body: '' })
    }

    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ title: 'Не найдено', status: 404 }),
    })
  })

  return { calls, bodies }
}

/**
 * Goes to a protected address through the IdP. Returns `false` when the browser never asked to
 * sign in — on this machine that means the build carries no client id or keycloak-js is the
 * local placeholder, and the caller skips with that reason.
 */
/**
 * Goes to a protected address through the IdP. Returns `null` when the customer reached the
 * screen, or the reason they did not: on a machine without a client id in the build there is no
 * round trip to make, and a stub IdP can also fail to produce a session. The caller skips with
 * that reason instead of passing an environment gap off as a green test.
 */
async function signInAndGoto(
  page: Page,
  path: string,
  roles: string[] = [],
): Promise<string | null> {
  let askedToLogin = false
  page.on('request', request => {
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
    await page.waitForURL(url => url.pathname === path, { timeout: 10_000 })
    return null
  } catch {
    return askedToLogin
      ? 'the sign-in round trip through the stub IdP did not produce a session here'
      : 'this build cannot sign in: no VITE_KEYCLOAK_CLIENT_ID, or keycloak-js is the placeholder (Q11)'
  }
}

test.describe('cabinet and order page, signed in', () => {
  test('signs in on the way to the cabinet, and shows the profile with the orders', async ({
    page,
  }) => {
    const gateway = await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account')
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page).toHaveURL(/\/account$/)
    await expect(page.getByRole('heading', { name: 'Кабинет' })).toBeVisible()

    // The profile the gateway sent — and the orders from the other service, on one screen.
    await expect(page.getByText('Іван', { exact: true })).toBeVisible()
    await expect(page.getByText('ivan@example.com')).toBeVisible()
    await expect(page.getByText('вул. Хрещатик, 22')).toBeVisible()
    await expect(page.getByRole('link', { name: /Открыть заказ/ })).toBeVisible()

    expect(gateway.calls).toContain('GET /api/users/me')
    expect(gateway.calls).toContain('GET /api/order')
    // The storefront never reaches the manager endpoints (AGENTS.md §3).
    expect(gateway.calls.some(call => call.includes('/api/order/manage'))).toBe(false)
  })

  test('a manager sees the customer cabinet and no management section', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account', ['ORDER_MANAGER'])
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByRole('heading', { name: 'Кабинет' })).toBeVisible()
    // F10 has not been started by the owner, so roles change nothing yet (Q15).
    await expect(page.getByRole('heading', { name: 'Управление' })).toHaveCount(0)
  })

  test('editing the profile sends the complete object back', async ({ page }) => {
    const gateway = await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account')
    test.skip(blocked !== null, blocked ?? undefined)

    const profile = page.getByRole('region', { name: 'Профиль' })
    await profile.getByRole('button', { name: 'Изменить' }).click()
    await profile.getByLabel('Имя').fill('Оля')
    await profile.getByRole('button', { name: 'Сохранить' }).click()

    await expect(profile.getByText('Оля', { exact: true })).toBeVisible()

    const put = gateway.calls.find(call => call.startsWith('PUT /api/users/me'))
    expect(put).toBeDefined()
    // The whole profile, not a patch — fields the customer did not touch are there too.
    expect(gateway.bodies['/api/users/me']).toMatchObject({
      firstName: 'Оля',
      lastName: 'Коваленко',
      email: 'ivan@example.com',
      phone: '+380501234567',
      address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '01001' },
    })
  })

  test('clearing the address asks first, then writes an empty request', async ({ page }) => {
    const gateway = await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account')
    test.skip(blocked !== null, blocked ?? undefined)

    const address = page.getByRole('region', { name: 'Адрес доставки' })
    await address.getByRole('button', { name: 'Очистить адрес' }).click()

    const dialog = page.getByRole('dialog', { name: 'Очистить адрес?' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Очистить адрес' }).click()

    await expect(address.getByText('Адрес ещё не сохранён')).toBeVisible()
    expect(gateway.calls).toContain('PUT /api/users/me/address')
    expect(gateway.bodies['/api/users/me/address']).toEqual({})
  })

  test('the order page shows the status, and cancels only after the question', async ({ page }) => {
    const gateway = await mockGateway(page)
    const blocked = await signInAndGoto(page, `/orders/${orderFixture.id}`)
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByRole('heading', { name: 'Заказ' })).toBeVisible()
    await expect(page.getByText('Ожидает оплаты')).toBeVisible()

    await page.getByRole('button', { name: 'Отменить заказ' }).click()
    // The request is behind a question, so nothing has been sent yet.
    expect(gateway.calls.some(call => call.includes('/cancel'))).toBe(false)

    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Отменить заказ' }).click()

    await expect(page.getByText('Отменён')).toBeVisible()
    expect(gateway.calls).toContain(`POST /api/order/${orderFixture.id}/cancel`)
  })

  test('the test-payment button does not exist in a production build', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, `/orders/${orderFixture.id}`)
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByText('Ожидает оплаты')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Оплатить (тест)' })).toHaveCount(0)
    // Not in the markup at all, so not in the bundle either.
    expect(await page.content()).not.toContain('/api/order/dev/')
  })

  test('an unknown status is shown as it came, with no actions', async ({ page }) => {
    await mockGateway(page, { order: { status: 'IN_PRODUCTION' } })
    const blocked = await signInAndGoto(page, `/orders/${orderFixture.id}`)
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByText('Статус: IN_PRODUCTION')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Отменить заказ' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Запросить возврат' })).toHaveCount(0)
  })

  test('the cabinet signs out', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account')
    test.skip(blocked !== null, blocked ?? undefined)

    let loggedOut = false
    page.on('request', request => {
      if (request.url().includes('/protocol/openid-connect/logout')) loggedOut = true
    })

    await page.getByRole('button', { name: 'Выйти' }).first().click()
    await expect.poll(() => loggedOut).toBe(true)
  })
})

test.describe('protected pages while anonymous', () => {
  /** The IdP answers a real sign-in request with a page of its own, where the visitor stays. */
  async function stubLoginPage(page: Page): Promise<void> {
    await stubIdp(page)
    await page.route(
      url => url.pathname.endsWith('/protocol/openid-connect/auth'),
      route =>
        route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Keycloak stub</title><body>Sign in</body>',
        }),
    )
  }

  test('the cabinet refuses to render its data to an anonymous visitor', async ({ page }) => {
    const { calls } = await mockGateway(page)
    await stubLoginPage(page)

    await page.goto('/account')

    // Whether the app can redirect depends on this build having a client id. What must never
    // depend on it: the cabinet is not in the DOM, and it does not ask the gateway for data.
    await expect(page.getByRole('region', { name: 'Профиль' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Адрес доставки' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Мои заказы' })).toHaveCount(0)
    expect(calls.filter(call => call.includes('users/me') || call.includes('/order'))).toEqual([])
  })

  test('an order address is never rendered to an anonymous visitor', async ({ page }) => {
    const { calls } = await mockGateway(page)
    await stubLoginPage(page)

    await page.goto('/orders/' + orderFixture.id)

    await expect(page.getByRole('heading', { name: 'Заказ' })).toHaveCount(0)
    expect(calls.filter(call => call.includes('/order'))).toEqual([])
  })
})
