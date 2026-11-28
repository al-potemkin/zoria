import { expect, test, type Page } from '@playwright/test'

/**
 * F4 E2E: the product page against a mocked gateway (route interception, no backend).
 *
 * Responses are built from `docs/backend/openapi/product-service.json` (`ProductResponse`
 * with `VariantResponse[]`), so this spec fails if the app stops honouring the contract.
 * The point of F4 is that price, SKU and availability are *variant* facts: every assertion
 * about them is made against the volume the customer has selected.
 */

type Variant = { sku: string; volumeMl: number; price: number; active: boolean; inStock: boolean }
type Product = {
  id: string
  name: string
  brand: string
  description: string
  gender: string
  scentFamilies: string[]
  mainImage: string
  gallery: string[]
  active: boolean
  variants: Variant[]
}

const product = (id: string, over: Partial<Product> = {}): Product => ({
  id,
  name: id === 'p-1' ? 'Écharde' : 'Cendre',
  brand: 'Maison Zoria',
  description: 'Дым, пачули и чуть ванили.',
  gender: 'UNISEX',
  scentFamilies: ['WOODY', 'AMBER'],
  mainImage: `https://cdn.example/${id}-1.jpg`,
  // The gallery repeats the main image: the strip has to survive that.
  gallery: [`https://cdn.example/${id}-1.jpg`, `https://cdn.example/${id}-2.jpg`],
  active: true,
  variants: [
    { sku: `${id}-30`, volumeMl: 30, price: 2100, active: true, inStock: false },
    { sku: `${id}-50`, volumeMl: 50, price: 3400, active: true, inStock: true },
    { sku: `${id}-100`, volumeMl: 100, price: 5400, active: true, inStock: true },
  ],
  ...over,
})

type GatewayOptions = {
  products?: Product[]
  /** Answer the catalogue endpoints too, so a test can arrive by clicking a tile. */
  withCatalogue?: boolean
}

async function mockGateway(page: Page, options: GatewayOptions = {}): Promise<void> {
  const products = options.products ?? [product('p-1'), product('p-2')]

  // A 1×1 PNG: the photographs are remote URLs and the strip must behave as if they loaded.
  await page.route(/cdn\.example/, (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    }),
  )

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url())

    if (options.withCatalogue && url.pathname === '/api/products') {
      return route.fulfill({
        json: {
          content: products.map((item) => ({
            id: item.id,
            name: item.name,
            brand: item.brand,
            gender: item.gender,
            mainImage: item.mainImage,
            minPrice: Math.min(...item.variants.map((variant) => variant.price)),
            volumes: item.variants.map((variant) => variant.volumeMl),
            inStock: item.variants.some((variant) => variant.inStock),
          })),
          page: 0,
          size: 20,
          totalElements: products.length,
          totalPages: 1,
        },
      })
    }

    if (options.withCatalogue && url.pathname === '/api/products/filters') {
      return route.fulfill({
        json: {
          brands: [{ value: 'Maison Zoria', count: 2 }],
          genders: [{ value: 'UNISEX', count: 2 }],
          scents: [{ value: 'WOODY', count: 2 }],
          volumes: [{ value: 50, count: 2 }],
          price: { min: 2100, max: 5400 },
          inStockCount: 2,
        },
      })
    }

    const id = url.pathname.split('/').pop() ?? ''
    const found = products.find((candidate) => candidate.id === id)

    if (!found) {
      return route.fulfill({
        status: 404,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          title: 'Not Found',
          detail: 'product-service has no product id=internal-ref-77',
          status: 404,
          traceId: 'trace-product-1',
        }),
      })
    }

    return route.fulfill({ json: found })
  })
}

/**
 * Money as it appears on screen. Only the digits are matched: `Intl` writes the same amount
 * as «2 100 ₴» in Node (unit tests) and «2 100 грн» in the browser.
 */
const price = (value: number): RegExp =>
  new RegExp(value.toLocaleString('uk-UA').replace(/[\s\u00a0\u202f]/g, '\\s'))

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true })
const variantChip = (page: Page, volume: number) =>
  page.getByRole('button', { name: new RegExp(`${volume}\\s+мл`) })
const addButton = (page: Page) => page.getByRole('button', { name: 'В корзину', exact: true })
/** The price the page quotes for the chosen volume — chips no longer repeat it. */
const shownPrice = (page: Page, value: number) =>
  page.locator('main p').filter({ hasText: price(value) })
const cartLink = (page: Page) => page.getByRole('link', { name: /Корзина/ }).first()

test.describe('product page', () => {
  test('shows the product with the data the backend sent', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')

    await expect(heading(page, 'Écharde')).toBeVisible()
    await expect(page.getByText('Maison Zoria', { exact: true })).toBeVisible()
    await expect(page.getByText('Дым, пачули и чуть ванили.')).toBeVisible()
    // Enum values arrive in English and are never shown as sent.
    await expect(page.getByText('Унисекс', { exact: true })).toBeVisible()
    await expect(page.getByText('Древесные, Амбровые', { exact: true })).toBeVisible()

    // The first volume is sold out, so the preselection is the first available one.
    await expect(shownPrice(page, 3400)).toBeVisible()
    await expect(page.getByText('p-1-50', { exact: true })).toBeVisible()
    await expect(variantChip(page, 50)).toHaveAttribute('aria-pressed', 'true')
    // A chip names only its volume in ml; the price of the chosen volume is written once.
    expect(await variantChip(page, 50).textContent()).toBe('50 мл')
    expect(await variantChip(page, 100).textContent()).toBe('100 мл')
    await expect(shownPrice(page, 3400)).toHaveCount(1)
  })

  test('keeps the description in the same block as gender and profile', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')
    // `allTextContents` does not wait: the product has to be on screen first.
    await expect(heading(page, 'Écharde')).toBeVisible()

    const fields = page.locator('main dl').first()
    expect(await fields.locator('dt').allTextContents()).toEqual([
      'Пол:',
      'Ароматика:',
      'Описание:',
    ])
    await expect(fields.getByText('Дым, пачули и чуть ванили.')).toBeVisible()
  })

  test('puts the wide cart button to the right of the price it confirms', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockGateway(page)
    await page.goto('/products/p-1')

    const button = await addButton(page).boundingBox()
    const price = await shownPrice(page, 3400).boundingBox()
    expect(button).not.toBeNull()
    expect(price).not.toBeNull()
    if (!button || !price) return

    // Same line, price left, action right — and the action is wider than a word.
    expect(Math.abs(button.y - price.y)).toBeLessThan(button.height)
    expect(button.x).toBeGreaterThan(price.x)
    expect(button.width).toBeGreaterThanOrEqual(250)
  })

  test('is reachable by clicking a tile in the catalogue', async ({ page }) => {
    await mockGateway(page, { withCatalogue: true })
    await page.goto('/catalogue')

    await page.locator('a[href="/products/p-2"]').click()

    await expect(page).toHaveURL(/\/products\/p-2$/)
    await expect(heading(page, 'Cendre')).toBeVisible()
  })

  test('moves the price and the SKU with the chosen volume', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')

    await expect(shownPrice(page, 3400)).toBeVisible()

    await variantChip(page, 100).click()
    await expect(shownPrice(page, 5400)).toBeVisible()
    await expect(page.getByText('p-1-100', { exact: true })).toBeVisible()
    await expect(variantChip(page, 100)).toHaveAttribute('aria-pressed', 'true')

    // The sold-out volume is listed and says why, but it is not pressable: the page keeps
    // quoting the volume that can actually be bought.
    await expect(variantChip(page, 30)).toContainText('Нет в наличии')
    await expect(variantChip(page, 30)).toBeDisabled()
    await expect(shownPrice(page, 5400)).toBeVisible()
    await expect(page.getByText('p-1-100', { exact: true })).toBeVisible()
  })

  test('keeps a sold-out product open but refuses to add it', async ({ page }) => {
    await mockGateway(page, {
      products: [
        product('p-1', {
          variants: [
            { sku: 'p-1-30', volumeMl: 30, price: 2100, active: true, inStock: false },
            { sku: 'p-1-50', volumeMl: 50, price: 3400, active: true, inStock: false },
          ],
        }),
      ],
    })
    await page.goto('/products/p-1')

    await expect(heading(page, 'Écharde')).toBeVisible()

    // Nothing can be bought, so nothing is offered: no cart button and no price either.
    await expect(addButton(page)).toHaveCount(0)
    await expect(shownPrice(page, 3400)).toHaveCount(0)
    await expect(shownPrice(page, 2100)).toHaveCount(0)

    // It is a fact about the product: stated once, together with the SKU — not repeated on
    // every volume.
    await expect(page.getByText('Нет в наличии')).toHaveCount(1)
    await expect(variantChip(page, 30)).toBeDisabled()
    await expect(variantChip(page, 50)).toBeDisabled()
    await expect(page.getByText('Нет в наличии').locator('..')).toContainText('Артикул: p-1-30')

    // The cart stays empty, so the header shows no badge at all.
    await expect(cartLink(page)).toHaveText('Корзина')
  })

  test('writes brand and name in one voice and puts the way back next to the photograph', async ({
    page,
  }) => {
    await mockGateway(page)
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/products/p-1')
    await expect(heading(page, 'Écharde')).toBeVisible()

    // The brand is the name's equal — same typeface, same size — quieter by colour only.
    const type = await page.evaluate(() => {
      const read = (el: Element) => {
        const cs = getComputedStyle(el)
        return [
          cs.fontFamily,
          cs.fontSize,
          cs.fontWeight,
          cs.textTransform,
          cs.letterSpacing,
        ].join('|')
      }
      const name = document.querySelector('main h1')!
      return { brand: read(name.previousElementSibling!), name: read(name) }
    })
    expect(type.brand).toBe(type.name)

    // «Вернуться в каталог» belongs with what it opens, not in a band of free space: the
    // distance is measured from the words themselves to the top of the photograph.
    const gap = await page.evaluate(() => {
      const link = document.querySelector('main a[href="/catalogue"]')!
      const text = [...link.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!
      const range = document.createRange()
      range.selectNodeContents(text)
      const photo = document.querySelector('main img')!.getBoundingClientRect()
      return Math.round(photo.top - range.getBoundingClientRect().bottom)
    })
    expect(gap).toBeLessThanOrEqual(36)
  })

  test('adds the selected volume to the cart, and the cart proves it', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')

    await variantChip(page, 100).click()
    await addButton(page).click()

    await expect(cartLink(page)).toContainText('1 товар в корзине')

    await page.goto('/cart')
    const line = page.locator('li').filter({ has: page.getByRole('link', { name: 'Écharde', exact: true }) })
    await expect(line.filter({ hasText: '100 мл' })).toBeVisible()
    // The cart prices the line with the gateway value for that SKU, not with the tile price.
    await expect(page.locator('main')).toContainText(price(5400))
  })

  test('adds it once more as a quantity of the same line', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')

    await addButton(page).click()
    await expect(cartLink(page)).toContainText('1 товар в корзине')

    await addButton(page).click()
    await expect(cartLink(page)).toContainText('2 товара в корзине')

    await page.goto('/cart')
    await expect(page.getByRole('spinbutton', { name: 'Количество' })).toHaveValue('2')
  })

  test('moves through the photographs with arrows, thumbnails and the counter', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/products/p-1')

    const strip = page.getByRole('group', { name: 'Фотографии товара' })
    await expect(strip).toBeVisible()
    // Two distinct photographs: the gallery repeats the main one.
    await expect(page.getByRole('img', { name: 'Écharde, Maison Zoria' })).toHaveCount(1)
    await expect(strip.getByText('1 из 2')).toBeVisible()

    await page.getByRole('button', { name: 'Следующее фото' }).click()
    await expect(strip.getByText('2 из 2')).toBeVisible()

    await page.getByRole('button', { name: 'Предыдущее фото' }).click()
    await expect(strip.getByText('1 из 2')).toBeVisible()

    await page.getByRole('button', { name: 'Фото 2' }).click()
    await expect(strip.getByText('2 из 2')).toBeVisible()
  })

  test('answers a product the gateway does not know in the customer’s language', async ({ page }) => {
    await mockGateway(page, { products: [product('p-1')] })
    await page.goto('/products/secret-9')

    await expect(page.getByRole('heading', { name: 'Товар не найден' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Смотреть каталог' })).toBeVisible()
    // Never the gateway's own words, never an internal reference.
    await expect(page.locator('body')).not.toContainText('product-service')
    await expect(page.locator('body')).not.toContainText('internal-ref-77')
  })

  test('lays out at 375, 768 and 1280 without escaping the screen', async ({ page }) => {
    await mockGateway(page)

    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/products/p-1')

      await expect(heading(page, 'Écharde')).toBeVisible()
      await expect(addButton(page)).toBeEnabled()

      // 768 is where the two-column layout begins: the risky width is the breakpoint itself.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

      const box = await addButton(page).boundingBox()
      expect(box).not.toBeNull()
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width)
    }
  })
})
