import { expect, test, type Page, type Route } from '@playwright/test'

import { signInAndGoto, stubIdp } from './idp'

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

  test('a manager sees the customer cabinet, and the management block only for a panel that exists', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account', ['ORDER_MANAGER'])
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByRole('heading', { name: 'Кабинет' })).toBeVisible()
    // An ORDER_MANAGER has a panel, so the block is offered and points at the URL of the
    // requirements. The other two panels exist in this build too, but this token names one role — and
    // a link to a screen the gateway would answer with `403` is a door that only looks open.
    await expect(page.getByRole('heading', { name: 'Управление' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Заказы' })).toHaveAttribute('href', /\/account\/manage\/orders$/)
    await expect(page.getByRole('link', { name: 'Товары' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Склад' })).toHaveCount(0)
  })

  /** F10a (2026-12-03): the product panel is the third one, at the owner's own address. */
  test('a product manager is taken to the products panel', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account', ['PRODUCT_MANAGER'])
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByRole('heading', { name: 'Управление' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Товары' })).toHaveAttribute(
      'href',
      /\/account\/manage\/products$/,
    )
    await expect(page.getByRole('link', { name: 'Заказы' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Склад' })).toHaveCount(0)
  })

  test('the stock panel is the one thing the cabinet offers an inventory manager', async ({ page }) => {
    await mockGateway(page)
    const blocked = await signInAndGoto(page, '/account', ['INVENTORY_MANAGER'])
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByRole('heading', { name: 'Управление' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Склад' })).toHaveAttribute('href', /\/account\/manage\/stock$/)
    // A role is offered its own panel only: the orders tab belongs to ORDER_MANAGER and the product
    // one to PRODUCT_MANAGER. Neither is offered as a broken or borrowed link.
    await expect(page.getByRole('link', { name: 'Заказы' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Товары' })).toHaveCount(0)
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

  /**
   * The products panel of F10a, to a visitor with no token at all. AGENTS.md §3: the panel is the only
   * place product writes live, so the one thing that may never depend on a redirect having worked is
   * that an anonymous browser neither shows the panel nor asks the gateway for its list.
   */
  test('the products panel is not in the DOM, and its list is not read, for an anonymous visitor', async ({
    page,
  }) => {
    const { calls } = await mockGateway(page)
    await stubLoginPage(page)

    await page.goto('/account/manage/products')

    await expect(page.getByRole('button', { name: 'Добавить товар' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Товары' })).toHaveCount(0)
    expect(calls.filter(call => call.includes('/api/products'))).toEqual([])
  })
})
