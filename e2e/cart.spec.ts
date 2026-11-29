import { expect, test, type Page } from '@playwright/test'

/**
 * F5 E2E: the cart against a mocked gateway (route interception, no backend).
 *
 * The cart lives in `localStorage`, so the specs write the exact shape the store persists
 * (`{ state: { lines: [] }, version: 1 }` under the store's key) and then reload — that is
 * how "the cart survives a reload" is proven. Adding from a product page is F4; what is
 * tested here is everything the cart itself owns: lines per variant SKU, quantity rules,
 * the refresh against the gateway, the unavailable markers and persistence.
 */

type Variant = { sku: string; volumeMl: number; price: number; active: boolean; inStock: boolean }
type Product = { id: string; name: string; brand: string; mainImage: string; variants: Variant[] }

const line = (over: Record<string, unknown>) => ({
  productId: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: 'https://cdn.example/1.jpg',
  quantity: 1,
  ...over,
})

/** `ProductResponse` as the product snapshot defines it. SKUs are unique per product. */
const product = (id: string, over: Partial<Product> = {}): Product => ({
  id,
  name: id === 'p-1' ? 'Écharde' : 'Cendre',
  brand: 'Maison Zoria',
  mainImage: `https://cdn.example/${id}.jpg`,
  variants: [
    { sku: `${id}-50`, volumeMl: 50, price: 3400, active: true, inStock: true },
    { sku: `${id}-30`, volumeMl: 30, price: 2100, active: true, inStock: true },
  ],
  ...over,
})

type GatewayOptions = {
  /** Products the gateway serves; any other id answers `404`. */
  products?: Product[]
  /** Prices the gateway reports for a SKU, overriding the fixture above. */
  prices?: Record<string, number>
  /** SKUs the gateway reports as out of stock. */
  outOfStock?: string[]
  /** SKUs the gateway no longer lists at all. */
  removedSkus?: string[]
}

async function mockGateway(page: Page, options: GatewayOptions = {}): Promise<void> {
  const products = options.products ?? [product('p-1'), product('p-2')]

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop() ?? ''
    const found = products.find((candidate) => candidate.id === id)

    if (!found) {
      return route.fulfill({
        status: 404,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          title: 'Not Found',
          detail: 'product-service has no such product id=secret-internal-9',
          status: 404,
          traceId: 'trace-cart-1',
        }),
      })
    }

    const variants = found.variants
      .filter((variant) => !options.removedSkus?.includes(variant.sku))
      .map((variant) => ({
        ...variant,
        price: options.prices?.[variant.sku] ?? variant.price,
        inStock: options.outOfStock?.includes(variant.sku) ? false : variant.inStock,
      }))

    return route.fulfill({ json: { ...found, variants } })
  })
}

/**
 * Open the cart holding `lines`. The storage is written after the first boot and the page
 * is reloaded, so the app restores the cart the way a returning visitor does — and later
 * reloads in the same test see what the app itself saved, not this seed. The key is the
 * store's `CART_STORAGE_KEY` ('zoria.cart'); the callback cannot close over it because
 * Playwright serialises it into the page.
 */
async function openCart(page: Page, lines: unknown[] = []): Promise<void> {
  await page.goto('/cart')
  if (lines.length === 0) return

  await page.evaluate(
    (payload) => localStorage.setItem('zoria.cart', JSON.stringify({ state: { lines: payload }, version: 1 })),
    lines,
  )
  await page.reload()
}

/**
 * Money as it appears on screen. Only the digits are matched: `Intl` writes the same amount
 * as «2 100 ₴» in Node (unit tests) and «2 100 грн» in the browser, so the symbol is not a
 * stable thing to assert on.
 */
const price = (value: number): RegExp =>
  new RegExp(value.toLocaleString('uk-UA').replace(/[\s\u00a0\u202f]/g, '\\s'))

/** One cart line, addressed by its product name and its volume. */
const row = (page: Page, name: string, volume: string) =>
  page
    .locator('li')
    .filter({ has: page.getByRole('link', { name }) })
    .filter({ hasText: volume })

const totalLabel = (page: Page) => page.getByText('Итого', { exact: true })

test.describe('cart', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('shows the stored lines and sums them with the gateway prices', async ({ page }) => {
    await openCart(page, [
      line({ sku: 'p-1-50', quantity: 2 }),
      line({ sku: 'p-1-30', volumeMl: 30 }),
      line({ sku: 'p-2-30', productId: 'p-2', name: 'Cendre' }),
    ])

    await expect(page.getByRole('heading', { level: 1, name: 'Корзина' })).toBeVisible()
    // Two volumes of one perfume are two rows.
    await expect(row(page, 'Écharde', '50 мл')).toBeVisible()
    await expect(row(page, 'Écharde', '30 мл')).toBeVisible()
    await expect(row(page, 'Cendre', '30 мл')).toBeVisible()

    // 3400×2 + 2100 + 2100 — the gateway's prices, not the ones in storage.
    await expect(page.locator('main')).toContainText(price(3400 * 2 + 2100 + 2100))
    await expect(totalLabel(page)).toBeVisible()

    // The header counts the items of every line.
    await expect(page.getByRole('link', { name: 'Корзина 4 товара в корзине' }).first()).toBeVisible()
  })

  test('survives a reload, including a quantity the user changed', async ({ page }) => {
    await openCart(page, [line({ sku: 'p-1-50' })])
    await expect(totalLabel(page)).toBeVisible()

    await page.getByRole('button', { name: 'Увеличить количество' }).click()
    await expect(page.locator('main')).toContainText(price(6800))

    await page.reload()

    await expect(page.getByRole('spinbutton', { name: 'Количество' })).toHaveValue('2')
    await expect(page.locator('main')).toContainText(price(6800))
  })

  test('says the price changed and totals the new one', async ({ page }) => {
    await openCart(page, [line({ sku: 'p-1-50' })])
    // The gateway now asks 3900 for the line stored at 3200.
    await mockGateway(page, { prices: { 'p-1-50': 3900 } })

    await page.reload()

    await expect(page.getByText('Цена изменилась')).toBeVisible()
    await expect(page.locator('main')).toContainText(price(3900))
    await expect(totalLabel(page)).toBeVisible()
  })

  test('marks an out-of-stock line, keeps it and excludes it from the sum', async ({ page }) => {
    await mockGateway(page, { outOfStock: ['p-1-30'] })
    await openCart(page, [line({ sku: 'p-1-50' }), line({ sku: 'p-1-30', volumeMl: 30, quantity: 4 })])

    const gone = row(page, 'Écharde', '30 мл')
    await expect(gone).toContainText('Нет в наличии')
    await expect(gone).toContainText('Не участвует в сумме')
    // Still in the cart — only the user removes it.
    await expect(gone).toBeVisible()

    // Only the in-stock line is totalled, and checkout waits for a fixable cart.
    await expect(page.locator('main')).toContainText(price(3400))
    await expect(page.getByText('Удалите недоступные товары, чтобы оформить заказ')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Оформить заказ' })).toBeDisabled()
  })

  test('marks a SKU the product no longer offers', async ({ page }) => {
    await mockGateway(page, { removedSkus: ['p-1-30'] })
    await openCart(page, [line({ sku: 'p-1-50' }), line({ sku: 'p-1-30', volumeMl: 30 })])

    await expect(row(page, 'Écharde', '30 мл')).toContainText('Этот объём больше недоступен')
    await expect(page.locator('main')).toContainText(price(3400))
  })

  test('keeps a line whose product disappeared', async ({ page }) => {
    await mockGateway(page, { products: [product('p-1')] })
    await openCart(page, [
      line({ sku: 'p-1-50' }),
      line({ sku: 'gone', productId: 'p-404', name: 'Cendre', volumeMl: 100, price: 5400 }),
    ])

    await expect(page.getByText('Товар больше не продаётся')).toBeVisible()
    await expect(page.locator('main')).toContainText(price(3400))
    // The line stays with the display values from storage: the gateway has nothing left to say.
    const kept = row(page, 'Cendre', '100 мл')
    await expect(kept).toContainText('Не участвует в сумме')
    await expect(kept).toContainText(price(5400))
  })

  test('never shows the gateway’s own error text', async ({ page }) => {
    await mockGateway(page, { products: [product('p-1')] })
    await openCart(page, [line({ sku: 'gone', productId: 'p-404' })])

    await expect(page.getByText('Товар больше не продаётся')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('secret-internal-9')
    await expect(page.locator('body')).not.toContainText('product-service')
  })

  test('lets the user remove a line, and the removal survives a reload', async ({ page }) => {
    await openCart(page, [line({ sku: 'p-1-50' }), line({ sku: 'p-2-30', productId: 'p-2', name: 'Cendre' })])

    await page.getByRole('button', { name: 'Удалить Écharde' }).click()

    await expect(row(page, 'Écharde', '50 мл')).toHaveCount(0)
    await expect(row(page, 'Cendre', '30 мл')).toBeVisible()

    await page.reload()
    await expect(row(page, 'Écharde', '50 мл')).toHaveCount(0)
    await expect(page.locator('main')).toContainText(price(2100))
  })

  test('an empty cart asks the gateway for nothing', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) asked.push(request.url())
    })

    await page.goto('/cart')

    await expect(page.getByText('Корзина пуста')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Смотреть каталог' })).toBeVisible()
    // Nothing to check, so no request. The pause gives a stray query a chance to appear.
    await page.waitForTimeout(300)
    expect(asked).toEqual([])
  })

  test('states the warehouse check on one line where there is room for it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openCart(page, [line({ sku: 'p-1-50' })])

    const hint = page.getByText('Цены и наличие проверяются на складе')
    await expect(hint).toBeVisible()

    // One line of 12 px text with its leading; a broken sentence would be about double.
    const box = await hint.boundingBox()
    expect(box).not.toBeNull()
    expect(box?.height ?? 0).toBeLessThan(24)
  })

  test('lays a cart line in three sections: what it is, how many, what it costs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    // The photograph anchors the first section, so it has to load.
    await page.route((url) => url.hostname === 'cdn.example', (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64',
        ),
      }),
    )
    await openCart(page, [line({ sku: 'p-1-50', quantity: 2 })])

    const card = row(page, 'Écharde', '50 мл')
    await expect(card).toBeVisible()

    // What it is is one title (owner request): brand and name as a single string, and the
    // whole of it is the way to the perfume — the row holds no second link.
    const title = card.getByRole('link', { name: 'Maison Zoria Écharde' })
    await expect(title).toHaveCount(1)
    await expect(card.getByRole('link')).toHaveCount(1)
    const volume = card.getByText('50 мл', { exact: true })
    const stepper = card.getByRole('spinbutton', { name: 'Количество' })
    // The selector is the bordered group of three controls, not the number field inside it.
    const selector = stepper.locator('xpath=..')
    // One number is left on the line — the sum of it. Neither «Цена за штуку» nor «Сумма» is
    // printed: the row has just said which perfume and how many.
    const amount = card.locator('span.tabular-nums')
    await expect(amount).toHaveCount(1)
    await expect(card).not.toContainText('Цена за штуку')
    await expect(card).not.toContainText('Сумма')
    const total = amount.first()
    const remove = card.getByRole('button', { name: 'Удалить Écharde' })

    const photo = await card.locator('img').boundingBox()
    const titleBox = await title.boundingBox()
    const volumeBox = await volume.boundingBox()
    const step = await selector.boundingBox()
    const sum = await total.boundingBox()
    const trash = await remove.boundingBox()
    const rowBox = await card.boundingBox()
    for (const box of [photo, titleBox, volumeBox, step, sum, trash, rowBox]) {
      expect(box).not.toBeNull()
    }
    if (!photo || !titleBox || !volumeBox || !step || !sum || !trash || !rowBox) {
      return
    }

    // Section 1 · the photograph, and to its right the title, with the volume on the line
    // directly under it — the two are set without the space they used to carry (owner
    // request), so the volume stays part of the title it belongs to.
    expect(volumeBox.y).toBeGreaterThan(titleBox.y + titleBox.height - 1)
    expect(volumeBox.y - (titleBox.y + titleBox.height)).toBeLessThan(12)

    // Sections 1, 2, 3, in that order from the left edge to the right one.
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(step.x + 1)
    expect(step.x + step.width).toBeLessThanOrEqual(sum.x + 1)
    expect(sum.x + sum.width).toBeLessThanOrEqual(trash.x)
    // The distance from the quantity selector to the money and the distance from the money to
    // the basket are the same distance (owner request) — nothing in this row is clustered.
    const gapToMoney = sum.x - (step.x + step.width)
    const gapToBasket = trash.x - (sum.x + sum.width)
    expect(gapToBasket).toBeGreaterThanOrEqual(12)
    expect(Math.abs(gapToMoney - gapToBasket)).toBeLessThanOrEqual(2)
    // and it is the last thing in the row: the row ends where the basket ends.
    expect(rowBox.x + rowBox.width - (trash.x + trash.width)).toBeLessThan(2)

    // One row, three sections: every section reaches across the middle of the photograph, so
    // none of them has been pushed under it.
    const waist = photo.y + photo.height / 2
    for (const box of [step, sum, trash]) {
      expect(box.y).toBeLessThan(waist)
      expect(box.y + box.height).toBeGreaterThan(waist)
    }

    // The title wears the voice of the card — the serif, grown from the 18 px it used to be
    // (owner request) — and it is a link, so it takes the colour of a way.
    const voice = (el: HTMLElement) => ({
      family: getComputedStyle(el).fontFamily,
      size: getComputedStyle(el).fontSize,
      colour: getComputedStyle(el).color,
    })
    const titleVoice = await title.evaluate(voice)
    expect(titleVoice.family).toContain('Cormorant Garamond')
    expect(parseFloat(titleVoice.size)).toBeGreaterThanOrEqual(20)
    expect(titleVoice.colour).not.toBe('rgb(0, 0, 0)')
    expect(await title.getAttribute('href')).toContain('/products/p-1')
    // The photograph grew with them.
    expect(photo.width).toBeGreaterThanOrEqual(96)
  })

  test('restacks the cart line as the screen narrows, without a horizontal scrollbar', async ({
    page,
  }) => {
    // Where three sections would squeeze the words, the first takes the whole line and the
    // quantity and the money share the line under it. Where even those two do not fit — they
    // need 411 px between them — each takes a line of its own.
    for (const { width, share } of [
      { width: 768, share: true },
      { width: 375, share: false },
    ]) {
      await page.setViewportSize({ width, height: 720 })
      await openCart(page, [
        line({ sku: 'p-1-50', quantity: 3 }),
        line({ sku: 'p-2-30', productId: 'p-2', name: 'Cendre', quantity: 2 }),
      ])

      const card = row(page, 'Écharde', '50 мл')
      await expect(card).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0)

      const parts = await card.evaluate((li) => {
        const b = (el: Element) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, width: r.width, right: r.right, bottom: r.bottom }
        }
        return { what: b(li.children[0]), howMany: b(li.children[1]), cost: b(li.children[2]) }
      })

      // The sections keep their order downwards, and none of them wears on another: at a
      // phone's width the money on the right would gladly take the room the stepper is
      // standing in.
      expect(parts.howMany.y).toBeGreaterThan(parts.what.bottom - 1)
      if (share) {
        expect(Math.abs(parts.howMany.y - parts.cost.y)).toBeLessThan(10)
        expect(parts.howMany.right).toBeLessThanOrEqual(parts.cost.x + 1)
      } else {
        expect(parts.cost.y).toBeGreaterThan(parts.howMany.bottom - 1)
      }

      // The control and the way out are both inside the viewport, not off to the right.
      const stepper = await card.getByRole('button', { name: 'Увеличить количество' }).boundingBox()
      expect((stepper?.x ?? 0) + (stepper?.width ?? 0)).toBeLessThanOrEqual(width)
      const basket = await card.getByRole('button', { name: 'Удалить Écharde' }).boundingBox()
      expect((basket?.x ?? 0) + (basket?.width ?? 0)).toBeLessThanOrEqual(width)
    }
  })
})
