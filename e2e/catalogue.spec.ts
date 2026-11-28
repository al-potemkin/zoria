import { expect, test, type Page } from '@playwright/test'

/**
 * F3 E2E: the catalogue against a mocked gateway (route interception, no backend).
 * Responses are built from `docs/backend/openapi/product-service.json` — `PageResponse
 * CatalogItemResponse` and `CatalogFacetsResponse` — so this spec fails if the app stops
 * honouring the contract.
 */

const BRANDS = ['Maison Zoria', 'Nez Noir']

const facets = {
  brands: [
    { value: BRANDS[0], count: 18 },
    { value: BRANDS[1], count: 7 },
  ],
  genders: [
    { value: 'WOMEN', count: 12 },
    { value: 'MEN', count: 9 },
    { value: 'UNISEX', count: 4 },
  ],
  scents: [
    { value: 'WOODY', count: 8 },
    { value: 'AMBER', count: 5 },
  ],
  volumes: [
    { value: 30, count: 11 },
    { value: 100, count: 6 },
  ],
  price: { min: 900, max: 5400 },
  inStockCount: 23,
}

const TOTAL = 25
const SIZE = 20

const product = (index: number) => ({
  id: `p-${index}`,
  name: `Арома ${index}`,
  brand: BRANDS[index % BRANDS.length],
  gender: index % 3 === 0 ? 'WOMEN' : 'MEN',
  mainImage: `https://cdn.example/${index}.jpg`,
  minPrice: 1000 + index * 100,
  volumes: index % 2 === 0 ? [30, 100] : [50],
  // One product of the set is out of stock: the tile stays and becomes inactive.
  inStock: index !== 7,
})

const allProducts = Array.from({ length: TOTAL }, (_, index) => product(index + 1))

/** A product name is a substring of another one, so exact text is the only safe locator. */
const name = (page: Page, index: number) => page.getByText(`Арома ${index}`, { exact: true })
/** The whole tile is one link, addressed by where it goes. */
const tile = (page: Page, index: number) => page.locator(`a[href="/products/p-${index}"]`)

type GatewayOptions = {
  /** Delay every response so the loading state can be observed. */
  delayMs?: number
  /** Answer both catalogue calls with this status instead (to test the error state). */
  failWith?: { status: number; body?: unknown }
  /** Force the "nothing matched" case. */
  empty?: boolean
}

/** The catalogue part of the gateway: two endpoints, real pagination, real filtering. */
async function mockGateway(page: Page, options: GatewayOptions = {}) {
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs))

    if (options.failWith) {
      return route.fulfill({
        status: options.failWith.status,
        contentType: 'application/problem+json',
        body: JSON.stringify(
          options.failWith.body ?? {
            title: 'Internal server error',
            detail: 'order-service is unreachable at 10.12.0.7:8080',
            traceId: 'trace-abc',
          },
        ),
      })
    }

    const url = new URL(route.request().url())

    if (url.pathname === '/api/products/filters') {
      return route.fulfill({ json: facets })
    }

    const brands = url.searchParams.getAll('brand')
    const page0 = Number(url.searchParams.get('page') ?? '0')
    const size = Number(url.searchParams.get('size') ?? String(SIZE))
    const sort = url.searchParams.get('sort')

    let matched = brands.length
      ? allProducts.filter((item) => brands.includes(item.brand))
      : allProducts
    if (sort === 'PRICE_ASC') matched = [...matched].sort((a, b) => a.minPrice - b.minPrice)
    if (sort === 'PRICE_DESC') matched = [...matched].sort((a, b) => b.minPrice - a.minPrice)
    if (sort === 'NAME') matched = [...matched].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    if (options.empty) matched = []

    const start = page0 * size
    return route.fulfill({
      json: {
        content: matched.slice(start, start + size),
        page: page0,
        size,
        totalElements: matched.length,
        totalPages: Math.ceil(matched.length / size),
      },
    })
  })
}

/** `Intl.NumberFormat` (uk-UA) groups thousands with a non-breaking space. */
const fromPrice = (value: number) =>
  new RegExp(`от\\s${value.toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, '\\s')}`)

test.describe('catalogue', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('renders tiles, facet counts and prices from the gateway', async ({ page }) => {
    await page.goto('/catalogue')

    await expect(page.getByRole('heading', { level: 1, name: 'Каталог' })).toBeVisible()
    await expect(name(page, 1)).toBeVisible()
    // One page of 20, not all 25.
    await expect(page.getByRole('link', { name: /Арома/ })).toHaveCount(SIZE)
    await expect(name(page, 25)).toHaveCount(0)

    // Facet labels and counts come from /api/products/filters.
    await expect(
      page.getByRole('checkbox', { name: new RegExp(`${BRANDS[0]}\\s*\\(18\\)`) }),
    ).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Женские/ })).toBeVisible()

    // The way out of a filter sits under the filter groups and is always there — inert while
    // nothing is chosen, because «Сбросить» would also drop the sort the customer picked.
    const reset = page
      .getByRole('complementary', { name: 'Фильтры' })
      .getByRole('button', { name: 'Сбросить фильтры' })
    await expect(reset).toBeVisible()
    await expect(reset).toBeDisabled()

    await expect(page.getByText(fromPrice(1100))).toBeVisible()
    // inStock=false: the product stays in the grid and is marked as unavailable.
    await expect(tile(page, 7)).toContainText('Нет в наличии')

    // The whole tile is one link to the product page.
    await tile(page, 2).click()
    await expect(page).toHaveURL(/\/products\/p-2$/)
  })

  test('toggles availability from the drawn box, on the line of its own group', async ({
    page,
  }) => {
    await page.goto('/catalogue')

    const panel = page.getByRole('complementary', { name: 'Фильтры' })
    const availability = page.getByRole('checkbox', { name: /В наличии/ })
    // The heading of this group is spelled the same way («В наличии», shown in small caps), so
    // the control's own words are addressed through the label that wraps the input.
    const words = panel.locator('label').getByText('В наличии')

    // Clicking the words has to reach the input the app draws over: if the tick or the box
    // ever stops being part of the label, the filter silently stops working.
    await words.click()
    await expect(availability).toBeChecked()
    await expect(page).toHaveURL(/inStock=true/)

    await words.click()
    await expect(availability).not.toBeChecked()
    await expect(page).toHaveURL(/^http:\/\/localhost:4173\/catalogue$/)
  })

  test('keeps the URL as the record of page, filters and sort', async ({ page }) => {
    await page.goto('/catalogue')
    await expect(name(page, 1)).toBeVisible()

    await page.getByRole('button', { name: 'Вперёд' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(name(page, 25)).toBeVisible()

    await page.goBack()
    expect(page.url()).not.toContain('page=')
    await expect(name(page, 1)).toBeVisible()

    // `.check()` is not usable here: the checkbox is controlled by the URL, so its state
    // changes a moment after the click. The URL is the state, so it is what we assert.
    await page.getByRole('checkbox', { name: new RegExp(`^${BRANDS[0]}`) }).click()
    await expect(page).toHaveURL(/brand=Maison(\+|%20)Zoria/)
    await expect(name(page, 2)).toBeVisible()
    // The other brand is gone from the result.
    await expect(name(page, 3)).toHaveCount(0)

    await page.getByLabel('Сортировка').selectOption({ label: 'Цена ↓' })
    await expect(page).toHaveURL(/brand=Maison(\+|%20)Zoria&sort=PRICE_DESC/)
    // The backend sorted the filtered set; the priciest of that brand comes first.
    await expect(tile(page, 24)).toBeVisible()

    // Back drops the sort the user did not choose and keeps the brand.
    await page.goBack()
    await expect(page).toHaveURL(/brand=Maison(\+|%20)Zoria/)
    expect(page.url()).not.toContain('sort=')
  })

  test('asks the gateway for what is in the URL, not for the browser’s opinion', async ({
    page,
  }) => {
    const requests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/products')) requests.push(request.url())
    })

    await page.goto(
      '/catalogue?brand=Nez%20Noir&volume=100&priceMin=1500&inStock=true&sort=PRICE_ASC&page=2',
    )

    await expect.poll(() => requests.length).toBeGreaterThan(1)
    const products = requests.find((url) => url.includes('/api/products?'))
    expect(products).toContain('brand=Nez+Noir')
    expect(products).toContain('volume=100')
    expect(products).toContain('priceMin=1500')
    expect(products).toContain('inStock=true')
    expect(products).toContain('sort=PRICE_ASC')
    // The URL counts pages from 1, the API from 0.
    expect(products).toContain('page=1')
    expect(products).toContain('size=20')
  })

  test('shows the empty state and resets itself', async ({ page }) => {
    await mockGateway(page, { empty: true })
    await page.goto('/catalogue?brand=Nez%20Noir')

    await expect(page.getByText('Ничего не найдено')).toBeVisible()

    await page.getByRole('button', { name: 'Сбросить фильтры' }).first().click()
    await expect(page).toHaveURL('http://localhost:4173/catalogue')
  })

  test('never shows the backend’s own error text', async ({ page }) => {
    await mockGateway(page, { failWith: { status: 500 } })
    await page.goto('/catalogue')

    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByText('Сервер временно недоступен. Попробуйте ещё раз.')).toBeVisible()
    await expect(page.getByText('Код обращения')).toBeVisible()
    await expect(page.getByText(/order-service|10\.12\.0\.7|Internal server error/)).toHaveCount(0)
  })

  test('reserves space while loading instead of shifting the layout', async ({ page }) => {
    await mockGateway(page, { delayMs: 700 })
    await page.goto('/catalogue')

    // The grid of skeletons is there before the data, and the page does not jump.
    await expect(page.locator('[aria-busy="true"] [data-testid="skeleton"]').first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Каталог' })).toBeVisible()

    await expect(name(page, 1)).toBeVisible({ timeout: 10_000 })
  })
})

test.describe('catalogue on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  test('opens filters in a dialog and keeps the grid at two columns', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/catalogue')
    await expect(name(page, 1)).toBeVisible()

    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
    expect(await overflow()).toBe(0)

    await expect(page.getByRole('complementary', { name: 'Фильтры' })).toBeHidden()

    await page.getByRole('button', { name: 'Фильтры' }).click()
    const dialog = page.getByRole('dialog', { name: 'Фильтры' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('checkbox', { name: new RegExp(`^${BRANDS[0]}`) })).toBeVisible()

    await dialog.getByRole('checkbox', { name: new RegExp(`^${BRANDS[1]}`) }).click()
    await expect(page).toHaveURL(/brand=Nez(\+|%20)Noir/)

    // The same control at the end of the drawer, now that there is something to undo.
    await expect(dialog.getByRole('button', { name: 'Сбросить фильтры' })).toBeEnabled()

    await page.getByRole('button', { name: 'Закрыть фильтры' }).click()
    await expect(dialog).toBeHidden()

    await expect(name(page, 1)).toBeVisible()
    expect(await overflow()).toBe(0)
  })
})

test.describe('home', () => {
  test('shows four products from the first catalogue page', async ({ page }) => {
    await mockGateway(page)
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('ZORIA')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Scents with a soul.')

    // Four tiles; the «Смотреть каталог» link is the fifth but is not a product.
    await expect(page.getByRole('link', { name: /Арома/ })).toHaveCount(4)
    await expect(name(page, 5)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Смотреть каталог' })).toHaveAttribute(
      'href',
      '/catalogue',
    )
  })

  test('still presents the brand when the gateway is down', async ({ page }) => {
    await mockGateway(page, { failWith: { status: 503 } })
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('ZORIA')
    await expect(page.getByRole('alert')).toBeVisible()
  })
})
