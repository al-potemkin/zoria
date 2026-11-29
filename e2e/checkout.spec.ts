import { expect, test, type Page, type Route } from '@playwright/test'

import { signInAndGoto } from './idp'

/**
 * F7 E2E: checkout in a real browser against a mocked gateway (route interception, no backend —
 * requirements §3).
 *
 * What is worth proving here rather than in a unit test: the request that actually leaves the
 * browser. A component test can check the object `createOrder` was handed; only a browser test
 * sees the headers, so this is where the `Idempotency-Key` and the shape of the body are checked
 * on the wire. The cart is seeded through `localStorage` — the same shape the store persists —
 * so the flow starts the way a customer's starts: a filled cart, then sign-in on the way in.
 *
 * The two protected tests need a build that can sign in (Q13); when the session does not appear
 * they skip with the reason they found. The anonymous test runs either way.
 */

type Variant = { sku: string; volumeMl: number; price: number; active: boolean; inStock: boolean }

/** The cart line as `localStorage` holds it. Its `price` is a display value, never authoritative. */
const cartLine = {
  sku: 'p-1-50',
  productId: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/p-1.jpg',
  quantity: 2,
}

/** What the gateway really charges for that variant — deliberately different from the line above. */
const serverPrice = 3400

const profile = {
  firstName: 'Оля',
  lastName: 'Петренко',
  email: 'olia@example.com',
  phone: '+380501234567',
  address: { city: 'Львів', addressLine: 'вул. Дорошенка, 9' },
}

const order = {
  id: 'order-e2e-checkout',
  status: 'AWAITING_PAYMENT',
  totalAmount: 6800,
  createdAt: '2026-03-01T10:00:00Z',
  items: [{ sku: 'p-1-50', productName: 'Écharde', volumeMl: 50, quantity: 2, price: 3400 }],
  delivery: { recipientName: 'Оля Петренко', recipientPhone: '+380501234567', city: 'Львів', address: 'вул. Дорошенка, 9' },
}

type Sent = { body: Record<string, unknown>; idempotencyKey: string | null }

async function mockGateway(
  page: Page,
  options: { orderStatus?: number; orderProblem?: unknown } = {},
): Promise<{ orderCalls: Sent[] }> {
  const orderCalls: Sent[] = []

  const json = (route: Route, body: unknown, status = 200): void =>
    void route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()

    if (path === '/api/users/me' && method === 'GET') return json(route, profile)

    if (path === '/api/products/p-1' && method === 'GET') {
      return json(route, {
        id: 'p-1',
        name: 'Écharde',
        brand: 'Maison Zoria',
        description: 'Дым, ирис и воск.',
        mainImage: 'https://cdn.example/p-1.jpg',
        gallery: [],
        category: null,
        createdAt: '2026-01-01T10:00:00Z',
        variants: [{ sku: 'p-1-50', volumeMl: 50, price: serverPrice, active: true, inStock: true }] as Variant[],
      })
    }

    if (path === '/api/order' && method === 'POST') {
      orderCalls.push({
        body: (request.postDataJSON() ?? {}) as Record<string, unknown>,
        // Playwright lower-cases header names; the header is what the gateway will see.
        idempotencyKey: request.headers()['idempotency-key'] ?? null,
      })

      if (options.orderStatus && options.orderStatus !== 201) {
        return route.fulfill({
          status: options.orderStatus,
          contentType: 'application/problem+json',
          body: JSON.stringify(
            options.orderProblem ?? { title: 'Conflict', status: 409, traceId: 'trace-e2e-409' },
          ),
        })
      }

      return json(route, order, 201)
    }

    if (path.startsWith('/api/order/') && method === 'GET') return json(route, order)

    return json(route, { title: 'Не найдено', status: 404 }, 404)
  })

  return { orderCalls }
}

/** Puts the cart where the store keeps it, then reloads the page so the store reads it. */
async function seedCart(page: Page, lines: unknown[] = [cartLine]): Promise<void> {
  await page.goto('/')
  await page.evaluate((seed) => {
    window.localStorage.setItem('zoria.cart', JSON.stringify({ state: { lines: seed }, version: 1 }))
  }, lines)
}

const money = (value: number): RegExp => new RegExp(String(value).replace(/\d/g, '\\d'))

/** The one number a row shows: the server's price for that line. */
const lineTotal = money(serverPrice * cartLine.quantity)

test.describe('checkout, signed in', () => {
  test('sends only the cart and what the customer typed, with one idempotency key', async ({
    page,
  }) => {
    const gateway = await mockGateway(page)
    await seedCart(page)
    const blocked = await signInAndGoto(page, '/checkout')
    test.skip(blocked !== null, blocked ?? undefined)

    // The form arrived with the profile in it, so the customer is not asked to retype an address.
    await expect(page.getByLabel('Имя и фамилия получателя')).toHaveValue('Оля Петренко')

    // Step 2: the composition is priced by the gateway, not by the stored display price.
    await page.getByRole('button', { name: 'Далее' }).click()
    await expect(page.getByRole('button', { name: 'Оформить заказ' })).toBeEnabled()
    await expect(page.getByText(lineTotal).first()).toBeVisible()

    await page.getByRole('button', { name: 'Оформить заказ' }).click()
    await expect(page).toHaveURL(new RegExp(`/orders/${order.id}$`))

    expect(gateway.orderCalls).toHaveLength(1)
    const sent = gateway.orderCalls[0]!.body

    // The order is intent: which variant, how many, where to deliver. Prices are not in it,
    // because the backend is the authority on them (AGENTS §7).
    expect(sent).toEqual({
      items: [{ sku: 'p-1-50', quantity: 2 }],
      delivery: {
        recipientName: 'Оля Петренко',
        recipientPhone: '+380501234567',
        city: 'Львів',
        address: 'вул. Дорошенка, 9',
      },
    })
    expect(JSON.stringify(sent)).not.toContain('price')
    expect(JSON.stringify(sent)).not.toContain(String(serverPrice))

    // The header the gateway deduplicates by: one UUID per attempt.
    expect(gateway.orderCalls[0]!.idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )

    // The cart is emptied only because the order was created.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = window.localStorage.getItem('zoria.cart')
          const parsed = raw ? (JSON.parse(raw) as { state?: { lines?: unknown[] } }) : null
          return parsed?.state?.lines?.length ?? 0
        }),
      )
      .toBe(0)
  })

  test('a rejected order keeps the cart and the same idempotency key on retry', async ({
    page,
  }) => {
    const gateway = await mockGateway(page, { orderStatus: 409 })
    await seedCart(page)
    const blocked = await signInAndGoto(page, '/checkout')
    test.skip(blocked !== null, blocked ?? undefined)

    await expect(page.getByLabel('Имя и фамилия получателя')).toHaveValue('Оля Петренко')
    await page.getByRole('button', { name: 'Далее' }).click()
    await page.getByRole('button', { name: 'Оформить заказ' }).click()

    // Nothing was created: the customer stays on checkout and is told to look at the cart.
    await expect(page).toHaveURL(/\/checkout$/)
    await expect(page.getByText('Заказ не оформлен')).toBeVisible()
    await expect(page.getByText('Товара не хватило на складе')).toBeVisible()

    const first = gateway.orderCalls[0]!.idempotencyKey
    expect(first).toMatch(/^[0-9a-f-]{36}$/)

    // The same attempt again — an identical request, so the same key. The customer stays on the
    // confirmation step, because a shortage is not a mistake in the form.
    await page.getByRole('button', { name: 'Оформить заказ' }).click()
    await expect.poll(() => gateway.orderCalls.length).toBe(2)

    expect(gateway.orderCalls[1]!.idempotencyKey).toBe(first)

    // And the cart is still there, so nothing has to be collected again.
    await expect(page.getByText('Écharde').first()).toBeVisible()
    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem('zoria.cart')
      const parsed = raw ? (JSON.parse(raw) as { state?: { lines?: unknown[] } }) : null
      return parsed?.state?.lines?.length ?? 0
    })
    expect(stored).toBe(1)
  })
})

test.describe('checkout while anonymous', () => {
  test('refuses to render its data, and asks to sign in instead', async ({ page }) => {
    const calls: string[] = []
    await page.route('**/api/**', async (route) => {
      calls.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await seedCart(page)

    // The stub answers a real sign-in request with a page of its own, where the visitor stays —
    // exactly where a customer without a session ends up.
    await page.route('**/protocol/openid-connect/auth**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Keycloak stub</title><body>Sign in</body>',
      }),
    )

    await page.goto('/checkout')
    // The homepage above asked the catalogue for its product list on its own; what matters from
    // here is that the protected screen asks for nothing of its own.

    // What matters is what the visitor can see and what left the browser: neither the form nor
    // a single gateway call. The URL is not a useful assertion here — the app may well stay at
    // /checkout while showing that sign-in is unavailable (Q11).
    await expect(page.getByLabel('Имя и фамилия получателя')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Оформить заказ' })).toHaveCount(0)
    await expect(page.getByText('Товары в корзине')).toHaveCount(0)

    // Give the app a moment to try: a protected screen that leaked would have asked already.
    await page.waitForTimeout(1000)
    const askedFor = calls.filter(
      (call) =>
        call.includes('/api/order') ||
        call.includes('/api/users/me') ||
        call.includes('/api/products/'),
    )
    expect(askedFor).toEqual([])

    // And the cart they came with is untouched.
    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem('zoria.cart')
      const parsed = raw ? (JSON.parse(raw) as { state?: { lines?: unknown[] } }) : null
      return parsed?.state?.lines?.length ?? 0
    })
    expect(stored).toBe(1)
  })
})
