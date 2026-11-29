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
/**
 * Volumes are a menu, not a row of buttons: one control that says which size is chosen, and
 * the list is the platform's own. `option` elements stay in the DOM while folded, so a test
 * can read what the menu would offer without opening it.
 */
const volumeMenu = (page: Page) => page.getByRole('combobox', { name: /Объём/ })
const volumeOption = (page: Page, volume: number) =>
  page.getByRole('option', { name: new RegExp(`${volume}\\s+мл`) })
const chooseVolume = (page: Page, volume: number) =>
  volumeMenu(page).selectOption({ label: `${volume} мл` })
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
    await expect(volumeMenu(page)).toHaveValue('p-1-50')
    // A menu names only volumes — the price of the chosen one is written once, above it — and
    // it names only the volumes the shop can actually ship.
    expect(await volumeOption(page, 50).textContent()).toBe('50 мл')
    expect(await volumeOption(page, 100).textContent()).toBe('100 мл')
    await expect(volumeOption(page, 30)).toHaveCount(0)
    await expect(shownPrice(page, 3400)).toHaveCount(1)
  })

  test('leaves the description under the press, and prints no word in front of it', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockGateway(page)
    await page.goto('/products/p-1')
    await expect(heading(page, 'Écharde')).toBeVisible()

    // The block of facts is two facts now: the description left it for the place under the
    // decision it explains, and it left without its label (owner request).
    const fields = page.locator('main dl').first()
    expect(await fields.locator('dt').allTextContents()).toEqual(['Пол:', 'Ароматика:'])
    await expect(page.getByText('Описание:')).toHaveCount(0)

    const description = page.getByText('Дым, пачули и чуть ванили.')
    await expect(description).toBeVisible()
    const prose = await description.boundingBox()
    const button = await addButton(page).boundingBox()
    const menu = await volumeMenu(page).boundingBox()
    expect(prose).not.toBeNull()
    expect(button).not.toBeNull()
    expect(menu).not.toBeNull()
    if (!prose || !button || !menu) return

    expect(prose.y).toBeGreaterThan(button.y + button.height)
    expect(prose.y).toBeGreaterThan(menu.y + menu.height)
    // The paragraph, not a table cell: it takes the column's whole measure to breathe in.
    const column = await page.locator('main h1').boundingBox()
    expect(prose.width).toBeGreaterThanOrEqual((column?.width ?? 0) * 0.9)
  })

  test('stacks money, size and action in the order the decision is made', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockGateway(page)
    await page.goto('/products/p-1')

    const money = await shownPrice(page, 3400).boundingBox()
    const menu = await volumeMenu(page).boundingBox()
    const button = await addButton(page).boundingBox()
    const sku = await page.getByText('Артикул: p-1-50').boundingBox()
    expect(money).not.toBeNull()
    expect(menu).not.toBeNull()
    expect(sku).not.toBeNull()
    expect(button).not.toBeNull()
    if (!money || !menu || !sku || !button) return

    // The price of the size, then the size, then the press — and the code under it, as the
    // receipt of what was pressed rather than a warning before it (owner request).
    expect(money.y).toBeLessThan(menu.y)
    expect(menu.y).toBeLessThan(button.y)
    expect(button.y + button.height).toBeLessThan(sku.y)
    // The price stands close over the volume block it prices (owner request): the two are one
    // answer, not two blocks of a form. Measured to the top of that block — its «Объём» label
    // included, since that is where the dropdown begins — this gap was 20 px before.
    const volumeBlock = page
      .locator('main label')
      .filter({ has: page.getByRole('combobox', { name: /Объём/ }) })
    const block = await volumeBlock.boundingBox()
    expect(block).not.toBeNull()
    if (block) {
      expect(menu.y).toBeGreaterThan(block.y)
      expect(block.y - (money.y + money.height)).toBeLessThan(18)
    }
    // The action is the widest thing in the block and reaches its right edge — as wide as the
    // size menu above it, never a small word floating under a full-width control.
    expect(button.width).toBeGreaterThanOrEqual(250)
    expect(button.width).toBeGreaterThanOrEqual(menu.width)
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

    await chooseVolume(page, 100)
    await expect(shownPrice(page, 5400)).toBeVisible()
    await expect(page.getByText('p-1-100', { exact: true })).toBeVisible()
    await expect(volumeMenu(page)).toHaveValue('p-1-100')

    // A volume that is not in stock is not offered at all: the menu holds the two the shop
    // can ship, and the page keeps quoting a volume that can actually be bought.
    await expect(volumeOption(page, 30)).toHaveCount(0)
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

    // It is a fact about the product, stated once. There is no size to choose from, so there
    // is no menu — and neither of the two sold-out sizes is named anywhere on the page.
    await expect(page.getByText('Нет в наличии')).toHaveCount(1)
    await expect(volumeMenu(page)).toHaveCount(0)
    await expect(page.getByText('p-1-30', { exact: true })).toHaveCount(0)
    await expect(page.getByText('p-1-50', { exact: true })).toHaveCount(0)

    // The cart stays empty, so the header shows no badge at all.
    await expect(cartLink(page)).toHaveText('Корзина')
  })

  test('writes the brand over the name, in two voices, and puts the way back next to the photograph', async ({
    page,
  }) => {
    await mockGateway(page)
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/products/p-1')
    await expect(heading(page, 'Écharde')).toBeVisible()

    // Two lines, two voices (owner request): the brand is the app's quiet small-caps label —
    // Inter, upper case, wide letters, the same voice a cart line or a filter group uses — and
    // the perfume itself is the one heading below it, in the serif it is sold by.
    const type = await page.evaluate(() => {
      const read = (el: Element) => {
        const cs = getComputedStyle(el)
        return {
          family: cs.fontFamily,
          size: parseFloat(cs.fontSize),
          transform: cs.textTransform,
          tracking: parseFloat(cs.letterSpacing),
        }
      }
      const productName = document.querySelector('main h1')!
      const brand = productName.previousElementSibling as HTMLElement
      return {
        brand: read(brand),
        name: read(productName),
        brandAboveName: brand.getBoundingClientRect().bottom <= productName.getBoundingClientRect().top,
        brandText: brand.textContent,
      }
    })

    expect(type.brandAboveName).toBe(true)
    expect(type.brandText).toBe('Maison Zoria') // written as sent, shown in upper case
    expect(type.brand.family).toContain('Inter')
    expect(type.brand.family).not.toContain('Cormorant')
    expect(type.brand.transform).toBe('uppercase')
    expect(type.brand.tracking).toBeGreaterThan(0)
    expect(type.name.family).toContain('Cormorant Garamond')
    expect(type.name.transform).toBe('none')
    expect(type.name.size).toBeGreaterThan(type.brand.size)
    // Both are larger than the app's usual small label and its usual page title (owner
    // request): this is the one heading a customer came to read.
    expect(type.brand.size).toBeGreaterThanOrEqual(13)
    expect(type.name.size).toBeGreaterThanOrEqual(36)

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

    await chooseVolume(page, 100)
    await addButton(page).click()

    await expect(cartLink(page)).toContainText('1 товар в корзине')

    await page.goto('/cart')
    const line = page.locator('li').filter({ has: page.getByRole('link', { name: /Maison Zoria Écharde/ }) })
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

  test('fits a photograph inside the square instead of cutting it', async ({ page }) => {
    await mockGateway(page)
    // A picture twice as wide as it is tall, in a frame that is square: the one case where
    // «fill the box» and «fit inside the box» give different pictures.
    await page.route(/cdn\.example/, (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"></svg>',
      }),
    )
    await page.goto('/products/p-1')

    const hero = page.getByRole('img', { name: 'Écharde, Maison Zoria' }).first()
    await expect(hero).toBeVisible()

    // The picture really is the wide one, and the frame really is a square.
    const natural = await hero.evaluate((node) => {
      const image = node as HTMLImageElement
      return [image.naturalWidth, image.naturalHeight]
    })
    expect(natural).toEqual([200, 100])
    const box = await hero.boundingBox()
    expect(box).not.toBeNull()
    expect(Math.abs((box?.width ?? 0) - (box?.height ?? 0))).toBeLessThanOrEqual(2)

    // So the only way the whole flacon is on screen is the fitted rule.
    await expect(hero).toHaveCSS('object-fit', 'contain')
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

  test('opens the size list downwards, and never above its own control', async ({ page }) => {
    await mockGateway(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/products/p-1')
    await expect(heading(page, 'Écharde')).toBeVisible()

    const menu = volumeMenu(page)
    /** Where the open list stands, measured against the control it belongs to. */
    const shape = () =>
      menu.evaluate((el) => {
        const select = el as HTMLSelectElement
        const box = select.getBoundingClientRect()
        const hit = document.elementFromPoint(
          Math.round(box.left + box.width / 2),
          Math.round(box.bottom + 20),
        )
        return {
          open: select.matches(':open'),
          controlBottom: Math.round(box.bottom),
          tops: [...select.options].map((option) => Math.round(option.getBoundingClientRect().top)),
          // Just under the control is where a pointer goes first: it has to be a row of the
          // list, not the page behind it.
          hit: hit?.tagName ?? 'none',
          fallbacks: getComputedStyle(select, '::picker(select)').positionTryFallbacks,
        }
      })

    await menu.focus()
    await page.keyboard.press('Alt+ArrowDown')
    await page.waitForTimeout(300)
    const roomy = await shape()

    // The list hangs under the control (owner request): every row of it starts below the
    // control's bottom edge, and the point just under the control belongs to a row.
    expect(roomy.open).toBe(true)
    expect(roomy.tops.length).toBeGreaterThan(1)
    expect(Math.min(...roomy.tops)).toBeGreaterThan(roomy.controlBottom)
    expect(roomy.hit).toBe('OPTION')
    // And the flip that would lift the list over the size being chosen is switched off for
    // this control (`.picker-below`, src/index.css). The catalogue's sort keeps its fallback —
    // a sort menu turning above near the bottom edge is a mercy; a size menu doing it is not.
    expect(roomy.fallbacks).toBe('none')

    // A short window with the control pinned to the bottom edge: the room below runs out and
    // the list still does not jump above the control.
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 1280, height: 320 })
    await page.evaluate(() => {
      document.querySelector('select')?.scrollIntoView({ block: 'end' })
    })
    await menu.focus()
    await page.keyboard.press('Alt+ArrowDown')
    await page.waitForTimeout(300)
    const tight = await shape()

    expect(tight.open).toBe(true)
    expect(Math.min(...tight.tops)).toBeGreaterThan(tight.controlBottom)
  })
})

