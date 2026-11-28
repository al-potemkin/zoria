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
  /** Answer the facets with this many brand values instead of the two. */
  brandCount?: number
}

/** The catalogue part of the gateway: two endpoints, real pagination, real filtering. */
/** The CDN is not the gateway: a 1×1 PNG puts the tiles in their loaded state, so the shape
 * of a photograph is something a test can measure. */
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function mockGateway(page: Page, options: GatewayOptions = {}) {
  await page.route((url) => url.hostname === 'cdn.example', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG_1X1, 'base64') }),
  )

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
      const many = options.brandCount
        ? Array.from({ length: options.brandCount }, (_, index) => ({
            value: `Бренд ${index + 1}`,
            count: 1,
          }))
        : facets.brands
      return route.fulfill({ json: { ...facets, brands: many } })
    }

    // The product behind a card: the quick-add panel under a hovered tile reads its sizes,
    // their SKUs and their prices here, exactly as the product page does.
    const asked = url.pathname.match(/^\/api\/products\/([^/]+)$/)
    if (asked) {
      const found = allProducts.find((item) => item.id === asked[1])
      if (!found) {
        return route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            title: 'Not Found',
            detail: 'product-service has no product',
            status: 404,
            traceId: 'trace-catalogue-1',
          }),
        })
      }

      return route.fulfill({
        json: {
          ...found,
          description: 'Дым, пачули и чуть ванили.',
          scentFamilies: ['WOODY'],
          gallery: [found.mainImage],
          active: true,
          variants: found.volumes.map((volumeMl) => ({
            sku: `${found.id}-${volumeMl}`,
            volumeMl,
            price: found.minPrice + volumeMl,
            active: true,
            inStock: found.inStock,
          })),
        },
      })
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
const grouped = (value: number) => value.toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, '\\s')
const fromPrice = (value: number) => new RegExp(`от\\s${grouped(value)}`)
const onePrice = (value: number) => new RegExp(grouped(value))

/** Geometry of one element, with the empty case answered once. */
const box = async (locator: ReturnType<Page['locator']>) => {
  const found = await locator.boundingBox()
  expect(found).not.toBeNull()
  if (!found) throw new Error('no geometry')
  return found
}
const bottom = async (locator: ReturnType<Page['locator']>) => {
  const found = await box(locator)
  return found.y + found.height
}

/** A removable tag above the grid: its accessible name says which filter it drops. */
const chip = (page: Page, label: string) =>
  page.getByRole('button', { name: `Убрать фильтр: ${label}` })
const priceChip = (page: Page, side: 'от' | 'до', value: number) =>
  page.getByRole('button', { name: new RegExp(`Убрать фильтр:\\s?${side}\\s${grouped(value)}`) })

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

    // One variant: the product has that one price, so «от» would be a hedge about a number
    // that is already exact. The mock gives odd ids a single volume.
    await expect(tile(page, 1).getByText(onePrice(1100))).toBeVisible()
    await expect(tile(page, 1)).not.toContainText(/от\s/)
    // Several variants: only the cheapest is known before the customer opens the product.
    await expect(tile(page, 2).getByText(fromPrice(1200))).toBeVisible()
    // inStock=false: the product stays in the grid and says so **on its photograph** — once, and
    // inside the picture's own box rather than as another line under the name. A perfume that
    // cannot be ordered is offered without a price.
    const soldOut = tile(page, 7)
    const plate = soldOut.getByText('Нет в наличии')
    await expect(plate).toHaveCount(1)
    // p-7 would wear 1 700 ₴ if it could be ordered.
    await expect(soldOut).not.toContainText(onePrice(1700))
    const picture = await soldOut.locator('img').boundingBox()
    const mark = await plate.boundingBox()
    expect(picture).not.toBeNull()
    expect(mark).not.toBeNull()
    if (picture && mark) {
      expect(mark.x).toBeGreaterThanOrEqual(picture.x)
      expect(mark.y).toBeGreaterThanOrEqual(picture.y)
      expect(mark.x + mark.width).toBeLessThanOrEqual(picture.x + picture.width)
      expect(mark.y + mark.height).toBeLessThanOrEqual(picture.y + picture.height)
    }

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

test.describe('catalogue filters', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('draws the photo square, the caption over two lines and the money under the name', async ({
    page,
  }) => {
    await page.goto('/catalogue')
    await expect(name(page, 1)).toBeVisible()

    // A perfume photo is a square here, and the picture is fitted inside that square rather
    // than cut by it: a flacon loses its meaning when its neck or its base is sawn off.
    const photo = tile(page, 2).locator('img')
    const photoBox = await photo.boundingBox()
    expect(photoBox).not.toBeNull()
    expect(Math.abs((photoBox?.width ?? 0) - (photoBox?.height ?? 0))).toBeLessThan(2)
    await expect(photo).toHaveCSS('object-fit', 'contain')

    // The card names no size: sizes are chosen under the card, or on the product page.
    await expect(tile(page, 2).getByText(/мл/)).toHaveCount(0)
    await expect(tile(page, 1).getByText(/мл/)).toHaveCount(0)

    // The money is the first line under the caption, and it starts where the caption starts.
    const card = await tile(page, 2).boundingBox()
    const caption = tile(page, 2).locator('p').first()
    const captionBox = await caption.boundingBox()
    const money = tile(page, 2).getByText(fromPrice(1200))
    const moneyBox = await money.boundingBox()
    expect(card).not.toBeNull()
    expect(captionBox).not.toBeNull()
    expect(moneyBox).not.toBeNull()
    if (!card || !captionBox || !moneyBox) return

    expect(moneyBox.x - card.x).toBeLessThan(2)
    // «Под названием», not «внизу карточки»: the gap is a line of breathing, not a column.
    expect(moneyBox.y - (captionBox.y + captionBox.height)).toBeLessThan(14)

    // Two lines are allotted to the caption — the name first, the brand under it (owner
    // request) — so the line under them starts at the same height in every tile of a row
    // however long the name turns out to be.
    const first = tile(page, 1).locator('p').first()
    await expect(first).toContainText('Nez Noir')
    await expect(first).toContainText('Арома 1')

    // The two lines are two voices (owner request): the name in the serif the perfume is sold
    // by, the brand in Inter — the voice this app writes brands in everywhere else — same size,
    // same weight, quieter by colour, and in capitals.
    const type = await first.evaluate((el) => {
      const read = (node: Element) => {
        const cs = getComputedStyle(node)
        return {
          family: cs.fontFamily,
          size: cs.fontSize,
          weight: cs.fontWeight,
          transform: cs.textTransform,
          tracking: cs.letterSpacing,
          color: cs.color,
        }
      }
      const [productName, brand] = [...el.querySelectorAll('span')]
      return {
        name: read(productName),
        brand: read(brand),
        lineHeight: getComputedStyle(el).lineHeight,
        nameOnTheFirstLine:
          productName.getBoundingClientRect().bottom <= brand.getBoundingClientRect().top,
      }
    })
    expect(type.brand.family).toContain('Inter')
    expect(type.brand.family).not.toContain('Cormorant')
    expect(type.name.family).toContain('Cormorant Garamond')
    expect(type.brand.size).toBe(type.name.size)
    expect(type.brand.weight).toBe(type.name.weight)
    expect(type.brand.tracking).toBe(type.name.tracking)
    // …and the brand is the muted of the two, which is most of what separates them now.
    expect(type.brand.color).not.toBe(type.name.color)
    // Capitals for the brand, as the owner asked. The transform draws them; the word in the
    // DOM stays as the backend spells it, so the card is still named after the real brand.
    expect(type.brand.transform).toBe('uppercase')
    expect(type.name.transform).toBe('none')
    await expect(tile(page, 2).locator('p').first().locator('span').nth(1)).toHaveText('Maison Zoria')
    expect(type.nameOnTheFirstLine).toBe(true)

    // The two lines are set close — 1.2 of the size, not the roomy default — while the block
    // still reserves both of them.
    const lineHeight = parseFloat(type.lineHeight)
    expect(lineHeight).toBeLessThanOrEqual(23)
    const captionHeight = (await first.boundingBox())?.height ?? 0
    expect(captionHeight).toBeGreaterThanOrEqual(Math.round(lineHeight * 2) - 1)
    const priceY = await tile(page, 1).getByText(onePrice(1100)).boundingBox()
    expect(priceY?.y).toBeCloseTo(moneyBox.y, -1)
  })

  test('folds a category down to its name, and keeps the filtering above the results', async ({
    page,
  }) => {
    await page.goto('/catalogue')
    const brands = page.getByRole('group', { name: 'Бренд' })
    await expect(brands.getByRole('checkbox', { name: /Nez Noir/ })).toBeVisible()

    await brands.getByRole('checkbox', { name: /Nez Noir/ }).click()
    // p-2 is the other brand: its disappearance is the proof the grid re-asked and answered.
    await expect(name(page, 2)).toHaveCount(0)
    // The value a customer chose is written where the results are — once, not twice.
    await expect(chip(page, 'Nez Noir')).toBeVisible()

    await brands.locator('summary').click()
    await expect(brands.getByRole('checkbox', { name: /Nez Noir/ })).toBeHidden()
    // A folded header names its category and nothing else.
    await expect(brands.locator('summary')).toHaveText('Бренд')
    // The filter itself is untouched by folding, and the tag still says it is there.
    await expect(name(page, 1)).toBeVisible()
    await expect(name(page, 3)).toBeVisible()
    await expect(chip(page, 'Nez Noir')).toBeVisible()

    await brands.locator('summary').click()
    await expect(brands.getByRole('checkbox', { name: /Nez Noir/ })).toBeChecked()
  })

  test('writes every chosen filter into a tag above the grid, and drops it from there', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/catalogue?brand=Nez%20Noir&gender=WOMEN&volume=30&priceMax=4000&inStock=true')
    const tags = page.getByRole('group', { name: 'Активные фильтры' })
    await expect(name(page, 1)).toBeVisible()

    for (const label of ['Nez Noir', 'Женские', '30 мл', 'В наличии']) {
      await expect(chip(page, label)).toBeVisible()
    }
    await expect(priceChip(page, 'до', 4000)).toBeVisible()

    // Between the tools and the tiles: the tags explain the grid they sit over.
    const strip = await tags.boundingBox()
    const firstTile = await name(page, 1).boundingBox()
    expect((strip?.y ?? 0) + (strip?.height ?? 0)).toBeLessThanOrEqual((firstTile?.y ?? 0) + 1)

    // And they stand in the row of tools itself, next to the sort rather than under it (owner
    // request): one line, the sort still at the right edge, the two of them siblings.
    const sortBox = await page.getByRole('combobox', { name: 'Сортировка' }).boundingBox()
    expect(strip).not.toBeNull()
    expect(sortBox).not.toBeNull()
    if (strip && sortBox) {
      expect(strip.y).toBeLessThan(sortBox.y + sortBox.height)
      expect(strip.y + strip.height).toBeGreaterThan(sortBox.y)
      expect(strip.x + strip.width).toBeLessThanOrEqual(sortBox.x + 1)
    }
    expect(
      await page.evaluate(
        () =>
          document.querySelector('[aria-label="Активные фильтры"]')?.parentElement ===
          document.querySelector('select[aria-label="Сортировка"]')?.closest('div')?.parentElement,
      ),
    ).toBe(true)

    const asked = page.waitForRequest((req) => {
      if (new URL(req.url()).pathname !== '/api/products') return false
      const q = new URL(req.url()).searchParams
      return q.has('gender') && !q.has('brand')
    })
    await chip(page, 'Nez Noir').click()
    await expect(asked).resolves.toBeTruthy()

    await expect(chip(page, 'Nez Noir')).toHaveCount(0)
    expect(page.url()).not.toContain('brand=')
    await expect(page.getByRole('checkbox', { name: /^Nez Noir/ })).not.toBeChecked()
    // Removing one tag leaves the rest of the filters standing.
    await expect(chip(page, 'Женские')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Женские/ })).toBeChecked()
  })

  test('gives the tags room of their own and stays out of the way on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 767 })
    await page.goto('/catalogue?brand=Nez%20Noir&scent=WOODY&gender=WOMEN&volume=30&inStock=true')
    const tags = page.getByRole('group', { name: 'Активные фильтры' })
    // The mock only answers with the chosen brand, so any tile is the proof the grid re-asked.
    await expect(page.locator('main a[href^="/products/"]').first()).toBeVisible()

    // Five tags on a 375 px screen wrap onto more than one line — and a press still removes.
    expect(((await tags.boundingBox())?.height ?? 0)).toBeGreaterThan(44)
    const box = await chip(page, 'Nez Noir').boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(32)
    expect(box?.height).toBeGreaterThanOrEqual(36)
    // Wrapping, not scrolling sideways: a narrow screen must not gain a horizontal bar.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0)

    await chip(page, 'Nez Noir').click()
    await expect(chip(page, 'Nez Noir')).toHaveCount(0)
  })

  test('keeps the sort where it stands when the tags run over into another line', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 950 })
    const strip = page.getByRole('group', { name: 'Активные фильтры' })
    const sort = page.getByRole('combobox', { name: 'Сортировка' })

    // One tag: the row of tools is one line high, and the sort stands at its top.
    await page.goto('/catalogue?brand=Nez%20Noir')
    await expect(name(page, 1)).toBeVisible()
    expect(((await strip.boundingBox())?.height ?? 0)).toBeLessThanOrEqual(44)
    const alone = await sort.boundingBox()
    expect(alone).not.toBeNull()

    // Nine tags: they run over into other lines — and the sort does not move. The tags grow
    // downward from the row they were given; the dropdown stays where it was put (owner
    // request: «если Активные фильтры занимают больше одной строки, выпадающий список не
    // должен переезжать вниз»).
    await page.goto(
      `/catalogue?${new URLSearchParams(
        [
          'Nez Noir',
          'Maison Zoria',
          'Sillage',
          'Atelier Vanille',
          'Oud & Sel',
          'Flaque',
          'Le Corps',
          'Cendre',
          'Neuf',
        ].map((brand) => ['brand', brand]),
      )}`,
    )
    await expect(name(page, 1)).toBeVisible()
    const wrapped = await strip.boundingBox()
    // Two lines of tags at least — the condition the owner described.
    expect((wrapped?.height ?? 0)).toBeGreaterThanOrEqual(70)

    const after = await sort.boundingBox()
    expect(after).not.toBeNull()
    if (!alone || !after || !wrapped) return
    // The point of the request: the same y as when there was a single line of tags.
    expect(Math.abs(after.y - alone.y)).toBeLessThan(1)
    // It has not drifted down into the taller block either: its middle still stands against
    // the first line of tags, where the row of tools begins.
    expect(after.y + after.height / 2).toBeLessThan(wrapped.y + 44)
    // and it is still to the right of the tags, on the same line as their first one.
    expect(after.x).toBeGreaterThan(wrapped.x + wrapped.width - 1)
    expect(after.y).toBeLessThan(wrapped.y + wrapped.height)
  })

  test('searches the brand list without touching the other categories', async ({ page }) => {
    await page.goto('/catalogue')

    await page.getByRole('searchbox', { name: 'Найти бренд' }).fill('Nez')

    await expect(page.getByRole('checkbox', { name: /^Nez Noir/ })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /^Maison/ })).toBeHidden()
    // The search belongs to brands only.
    await expect(page.getByRole('checkbox', { name: /Женские/ })).toBeVisible()

    await page.getByRole('checkbox', { name: /^Nez Noir/ }).click()
    await expect(page).toHaveURL(/brand=Nez/)
  })

  test('keeps a long category at ten rows and lets the rest be scrolled to', async ({ page }) => {
    await mockGateway(page, { brandCount: 14 })
    await page.goto('/catalogue')

    const brands = page.getByRole('group', { name: 'Бренд' })
    await expect(brands.getByRole('checkbox', { name: /^Бренд 10\s*\(/ })).toBeInViewport()
    // The eleventh exists but is out of view: the list is clipped, not shortened.
    const eleventh = brands.getByRole('checkbox', { name: /^Бренд 11\s*\(/ })
    await expect(eleventh).not.toBeInViewport()

    await eleventh.scrollIntoViewIfNeeded()
    await expect(eleventh).toBeInViewport()
    await eleventh.click()
    await expect(eleventh).toBeChecked()
  })

  test('asks for a price in digits and moves it on the scale the backend reported', async ({
    page,
  }) => {
    await page.goto('/catalogue')

    const min = page.getByRole('textbox', { name: 'Цена от' })
    const max = page.getByRole('textbox', { name: 'Цена до' })
    await expect(min).toHaveAttribute('inputmode', 'numeric')
    // A field with steppers can be changed by a wheel accident next to it; there are none.
    await expect(page.getByRole('spinbutton')).toHaveCount(0)

    await min.fill('1500')
    // Whatever the customer pastes in, only digits reach the query.
    await max.fill('3\u00a02e00')
    await expect(max).toHaveValue('3200')
    await expect(page).toHaveURL(/priceMin=1500/)
    await expect(page).toHaveURL(/priceMax=3200/)

    // The two handles live on the prices this catalogue actually has.
    const lower = page.getByRole('slider', { name: 'Цена от' })
    await expect(lower).toHaveAttribute('min', '900')
    await expect(lower).toHaveAttribute('max', '5400')
    // and they are drawn where the fields say the window is.
    await expect(lower).toHaveValue('1500')

    await lower.fill('2400')
    await expect(page).toHaveURL(/priceMin=2400/)
    // The fields follow the handle: one state, two ways to set it.
    await expect(min).toHaveValue('2400')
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

  test('is a way to the perfume and nothing more', async ({ page }) => {
    await mockGateway(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')

    const card = tile(page, 1)
    await expect(card).toBeVisible()
    // A hovered home card stays a card: no sizes, no cart button, and no size written on it.
    await card.hover()
    await page.waitForTimeout(300)
    await expect(page.getByRole('button', { name: 'В корзину' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Объём/ })).toHaveCount(0)
    await expect(card.getByText(/мл/)).toHaveCount(0)

    // The price follows the name at once instead of waiting on a line reserved for the row.
    const caption = await box(card.locator('p').first())
    const price = await box(card.locator('p').last())
    expect(price.y - (caption.y + caption.height)).toBeLessThan(10)

    // And the card still is that way: the link goes to the perfume.
    await expect(card).toHaveAttribute('href', '/products/p-1')
  })

  test('still presents the brand when the gateway is down', async ({ page }) => {
    await mockGateway(page, { failWith: { status: 503 } })
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('ZORIA')
    await expect(page.getByRole('alert')).toBeVisible()
  })
})

test.describe('catalogue furniture', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('gives the filter panel no scrollbar of its own and scrolls only a long list', async ({
    page,
  }) => {
    await mockGateway(page, { brandCount: 26 })
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/catalogue')
    await expect(page.getByRole('heading', { level: 1, name: 'Каталог' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Бренд 26/ })).toBeAttached()

    const shape = await page.locator('main aside').evaluate((aside) => {
      const panel = aside.firstElementChild as HTMLElement
      const lists = [...panel.querySelectorAll('div')].filter(
        (box) => (box as HTMLElement).style.maxHeight !== '',
      )
      return {
        pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        panelOverflow: `${getComputedStyle(panel).overflowX}/${getComputedStyle(panel).overflowY}`,
        panelScroll: {
          y: panel.scrollHeight - panel.clientHeight,
          x: panel.scrollWidth - panel.clientWidth,
        },
        lists: lists.map((box) => {
          const group = box.closest('details') as HTMLElement
          const own = box.getBoundingClientRect()
          const edge = group.getBoundingClientRect()
          return {
            scrolls: box.scrollHeight > box.clientHeight + 1,
            sideways: box.scrollWidth - box.clientWidth,
            // Where the list ends against where its own category ends, and the gutter its
            // scrollbar is given.
            pastRight: Math.round((own.right - edge.right) * 10) / 10,
            gutter: box.offsetWidth - box.clientWidth,
          }
        }),
      }
    })

    // Nothing in the filter is a scroll container, so nothing in it can show a scrollbar, and
    // the page does not run sideways either.
    expect(shape.pageOverflowX).toBe(0)
    expect(shape.panelOverflow).toBe('visible/visible')
    expect(shape.panelScroll.y).toBe(0)

    // The one list that outgrows its ten rows scrolls inside itself — and never sideways.
    expect(shape.lists[0].scrolls).toBe(true)
    expect(shape.lists.every((list) => list.sideways === 0)).toBe(true)

    // A list is as wide as the category it belongs to and no wider: it used to hang 6 px past
    // the group, which put its scrollbar outside the category's measure (owner request). The
    // gutter the scrollbar needs is reserved in every group, so the rows of a list are one
    // width whether or not that list happens to scroll.
    expect(shape.lists.every((list) => Math.abs(list.pastRight) <= 0.5)).toBe(true)
    expect(shape.lists.every((list) => list.gutter >= 4)).toBe(true)
  })

  test('leaves «В наличии» un-folded and draws no spare line in the panel', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/catalogue')
    const aside = page.locator('main aside')

    // Only the categories with a list fold; the availability switch is not a disclosure.
    await expect(aside.locator('summary')).toHaveText(['Бренд', 'Ароматика', 'Пол', 'Объём', 'Цена'])
    await expect(aside.getByRole('checkbox', { name: /В наличии/ })).toBeVisible()

    const rules = await aside.evaluate((node) => {
      const groups = [...(node.firstElementChild as HTMLElement).children] as HTMLElement[]
      const read = (el: HTMLElement) => getComputedStyle(el).borderTopWidth
      return { first: read(groups[0]), second: read(groups[1]), last: read(groups.at(-1)!) }
    })

    // The panel opens without a line above «Бренд» and closes without one above «Сбросить»:
    // the hairline under «Каталог» is the line that starts the whole block.
    expect(rules).toEqual({ first: '0px', second: '1px', last: '0px' })

    // And «Сбросить фильтры» belongs to the controls it clears: the distance from the last of
    // them to the button is the panel's own breathing, not a column's worth of air.
    const gap = await aside.evaluate((node) => {
      const rows = [...(node.firstElementChild as HTMLElement).children] as HTMLElement[]
      const lastControl = rows[rows.length - 2]
      const reset = rows[rows.length - 1].firstElementChild as HTMLElement
      return Math.round(reset.getBoundingClientRect().top - lastControl.getBoundingClientRect().bottom)
    })
    expect(gap).toBeLessThanOrEqual(10)
    expect(gap).toBeGreaterThanOrEqual(2)
  })

  test('opens the sort list under the control, never over the words it is choosing between', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 950 })
    await page.goto('/catalogue')
    // The page has more than one drawn select (a hovered card opens a size menu), so the sort
    // is addressed by the name it gives itself.
    const select = page.getByLabel('Сортировка')
    await select.evaluate((node) => {
      const el = node as HTMLSelectElement
      el.value = 'NEWEST'
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await expect(name(page, 1)).toBeVisible()

    await select.focus()
    await page.keyboard.press('Alt+ArrowDown')
    await page.waitForTimeout(300)
    expect(await select.evaluate((el) => el.matches(':open'))).toBe(true)

    // The control is 36 px tall. Its list starts below that, so the second option sits about
    // 84 px from the control's top edge. A menu drawn over the control would have its third
    // option there instead — «Цена ↓» — and that difference is the whole assertion.
    const point = await select.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + 84) }
    })
    await page.mouse.click(point.x, point.y)

    await expect(select).toHaveValue('PRICE_ASC')

    // Pressing the control while the list is open is the control doing its own job — closing —
    // and not a row of the list: the sort stays where it was.
    await select.focus()
    await page.keyboard.press('Alt+ArrowDown')
    await page.waitForTimeout(300)
    expect(await select.evaluate((el) => el.matches(':open'))).toBe(true)
    const inside = await select.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + 18) }
    })
    await page.mouse.click(inside.x, inside.y)

    await expect(select).toHaveValue('PRICE_ASC')
  })
})

/**
 * The offer a hovered card makes (owner request): the sizes of the perfume in a list that
 * opens downwards, the cart button one step under it, and the price of the card following
 * the size the pointer is looking at.
 */
test.describe('quick add under a card', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/catalogue')
    await expect(name(page, 1)).toBeVisible()
  })

  const addButton = (page: Page) => page.getByRole('button', { name: 'В корзину', exact: true })
  /** The size choice, whose own name says which size the card is set to. */
  const sizeChoice = (page: Page) => page.getByRole('button', { name: /^Объём/ })
  const sizeRow = (page: Page, volume: number) =>
    page.getByRole('option', { name: new RegExp(`^${volume} `) })

  /**
   * The same three, asked of one card rather than of the grid. A card lets go of its panel on a
   * grace, and a card lying under a neighbour's open menu can be found hovering it after the
   * page scrolled under a stationary cursor — for a moment two cards then have a panel, and a
   * grid-wide question has two answers. `..` is the wrapper that holds both the tile's link and
   * the panel hung under it.
   */
  const addButtonIn = (page: Page, index: number) =>
    tile(page, index).locator('..').getByRole('button', { name: 'В корзину', exact: true })
  const sizeChoiceIn = (page: Page, index: number) =>
    tile(page, index).locator('..').getByRole('button', { name: /^Объём/ })
  const sizeRowIn = (page: Page, index: number, volume: number) =>
    tile(page, index)
      .locator('..')
      .getByRole('option', { name: new RegExp(`^${volume} `) })
  /** The money line is the last line of the card. */
  const priceLine = (page: Page, index: number) => tile(page, index).locator('p').last()

  /**
   * What the browser is doing to a pop-up at this instant: the opacity it is caught at, the
   * visibility and clickability it really has, the seconds it is running, and the names of the
   * transitions it is running on the node (`getAnimations` answers with the live ones, not with
   * the stylesheet). `null` when the node has left the page.
   */
  const fadeState = (page: Page, selector: string) =>
    page.evaluate((css) => {
      const node = document.querySelector<HTMLElement>(css)
      if (!node) return null
      const style = getComputedStyle(node)
      return {
        opacity: Number(style.opacity),
        visibility: style.visibility,
        pointerEvents: style.pointerEvents,
        seconds: Number.parseFloat(style.transitionDuration) || 0,
        running: node
          .getAnimations()
          .map((animation) => (animation as { transitionProperty?: string }).transitionProperty)
          .filter((name): name is string => Boolean(name)),
      }
    }, selector)

  test('writes the one size as a fact on the card that has nothing to choose', async ({
    page,
  }) => {
    // p-1 comes in 50 мл only, so the panel states the size instead of opening a menu.
    await tile(page, 1).hover()

    const size = page.getByText('50 мл', { exact: true })
    await expect(size).toBeVisible()
    await expect(sizeChoice(page)).toHaveCount(0)
    await expect(addButton(page)).toBeVisible()

    // The size wears the measure of the button under it (owner request): one height, one
    // width, one corner — and the panel's ink outline, which is the only frame it draws for a
    // fact. Centred on both axes, because it is the card's size, not a label in a list.
    const sizeBox = await box(size)
    const buttonBox = await box(addButton(page))
    expect(Math.abs(sizeBox.height - buttonBox.height)).toBeLessThan(2)
    expect(Math.abs(sizeBox.width - buttonBox.width)).toBeLessThan(2)
    const drawn = await size.evaluate((el) => {
      const cs = getComputedStyle(el)
      return {
        borderTopWidth: cs.borderTopWidth,
        borderTopColor: cs.borderTopColor,
        display: cs.display,
        justify: cs.justifyContent,
        align: cs.alignItems,
        radius: cs.borderTopLeftRadius,
      }
    })
    expect(drawn).toEqual({
      borderTopWidth: '1px',
      // var(--color-ink) — the darkest token this app owns.
      borderTopColor: 'rgb(43, 38, 34)',
      display: 'flex',
      justify: 'center',
      align: 'center',
      radius: '3px',
    })
  })

  test('opens the size list downwards, and keeps the cart button close under its button', async ({
    page,
  }) => {
    // Nothing is offered while the pointer is away: a grid of cards would otherwise be a
    // grid of buttons, and the product list would not be read as a list.
    await expect(addButton(page)).toHaveCount(0)

    const card = await box(tile(page, 2))
    await tile(page, 2).hover()
    const choice = sizeChoice(page)
    await expect(choice).toBeVisible()

    // The panel belongs under the card, not over its neighbour.
    expect((await box(choice)).y).toBeGreaterThan(card.y + card.height - 1)

    // Closed, the cart button is one small step under the size choice — the two are one
    // decision, not two blocks of a form.
    expect((await box(addButton(page))).y - (await bottom(choice))).toBeLessThanOrEqual(8)

    await choice.click()
    await expect(page.getByRole('listbox')).toBeVisible()
    // Downwards: the first row starts under the button it belongs to.
    expect((await box(sizeRow(page, 30))).y).toBeGreaterThanOrEqual((await bottom(choice)) - 1)
  })

  test('wears the price of the size being looked at and keeps the price of the one chosen', async ({
    page,
  }) => {
    // p-2 is the two-size product of the set: «от» its cheapest (1 200), 1 230 for 30 мл,
    // 1 300 for 100 мл. Everything this card is asked comes from the card: the pointer ends up
    // inside the menu that covers the card below it, and that one answers too.
    await tile(page, 2).hover()
    const choice = sizeChoiceIn(page, 2)
    await expect(choice).toBeVisible()
    await expect(priceLine(page, 2)).toHaveText(fromPrice(1200))

    await choice.click()
    await sizeRowIn(page, 2, 100).hover()
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))
    await sizeRowIn(page, 2, 30).hover()
    await expect(priceLine(page, 2)).toHaveText(onePrice(1230))

    // Looking is not choosing: the pointer leaves the list and the card promises again.
    await choice.hover()
    await expect(priceLine(page, 2)).toHaveText(fromPrice(1200))

    // The list is still open, so choosing is one click away.
    await sizeRowIn(page, 2, 100).click()
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))

    // The choice holds while the panel is still in use…
    await addButtonIn(page, 2).hover()
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))
    // …and it is not a hover after all (owner request): the way out of the card takes the
    // panel away and leaves the price alone. The card still says 100 мл.
    await page.mouse.move(4, 4)
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))

    // The way back finds the offer where the customer left it — again asked of the card, not of
    // the grid.
    await tile(page, 2).hover()
    await expect(sizeChoiceIn(page, 2)).toHaveText(/100\s/)
  })

  test('fades the panel and its size list in and out instead of snapping to either', async ({
    page,
  }) => {
    // A fade has a middle; a jump does not. Each pop-up is caught about 40 ms into a 200 ms
    // transition — the browser is asked what it is actually running on the node, not what the
    // stylesheet promises.
    const card = await tile(page, 2).boundingBox()
    expect(card).not.toBeNull()

    // In, the panel: this hover is the moment the node is created, so the browser is given a
    // transparent frame to travel from (`@starting-style`) instead of a box born at full
    // opacity.
    await page.mouse.move(card!.x + card!.width / 2, card!.y + card!.height / 2)
    await page.waitForTimeout(40)
    const panelIn = await fadeState(page, 'div.fade-pop')
    expect(panelIn).not.toBeNull()
    expect(panelIn!.seconds).toBeGreaterThan(0)
    expect(panelIn!.running).toContain('opacity')
    expect(panelIn!.opacity).toBeLessThan(1)
    expect(panelIn!.visibility).toBe('visible')

    const choice = sizeChoice(page)
    await expect(choice).toBeVisible()

    // In, the size list: mounted by the same click that opens it, and fading from that frame.
    await choice.click()
    await page.waitForTimeout(40)
    const listIn = await fadeState(page, '[role="listbox"]')
    expect(listIn).not.toBeNull()
    expect(listIn!.running).toContain('opacity')
    expect(listIn!.opacity).toBeLessThan(1)
    await expect(page.getByRole('listbox')).toBeVisible()

    // Out, the size list: closed for the customer in the first frame — no listbox in the page
    // for a keyboard or a screen reader, nothing to click — and still drawn on its way out.
    await choice.click()
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await page.waitForTimeout(40)
    const listOut = await fadeState(page, '[role="listbox"]')
    expect(listOut).not.toBeNull()
    expect(listOut!.running).toContain('opacity')
    expect(listOut!.opacity).toBeGreaterThan(0)
    expect(listOut!.opacity).toBeLessThan(1)
    expect(listOut!.pointerEvents).toBe('none')

    // …and when the fade has had its time, the node has left the page.
    await expect
      .poll(() => fadeState(page, '[role="listbox"]'), { timeout: 2_000 })
      .toBeNull()

    // Out, the panel: a card lets go of the cursor on a grace (160 ms) and only then starts to
    // fade, so this samples the middle of the fade itself.
    await page.mouse.move(4, 4)
    await page.waitForTimeout(230)
    const panelOut = await fadeState(page, 'div.fade-pop')
    expect(panelOut).not.toBeNull()
    expect(panelOut!.running).toContain('opacity')
    expect(panelOut!.opacity).toBeGreaterThan(0)
    expect(panelOut!.opacity).toBeLessThan(1)
    expect(panelOut!.pointerEvents).toBe('none')

    // The offer is over for the keyboard and the screen reader too, not only for the eye.
    await expect(addButton(page)).toBeHidden()
  })

  test('opens the same offer to the keyboard, and prices what the arrows walk over', async ({
    page,
  }) => {
    // Focus rests on the card the way a pointer does: the offer appears without a click.
    await tile(page, 2).focus()
    const choice = sizeChoice(page)
    await expect(choice).toBeVisible()
    await expect(priceLine(page, 2)).toHaveText(fromPrice(1200))

    await choice.focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('listbox')).toBeVisible()
    // Walking down the list is the same look as a pointer over a row: the price follows.
    await page.keyboard.press('ArrowDown')
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))

    await page.keyboard.press('Enter')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(priceLine(page, 2)).toHaveText(onePrice(1300))

    // Tab now goes to the cart button, and pressing it takes the size that was chosen.
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('link', { name: /Корзина/ }).first()).toContainText(
      '1 товар в корзине',
    )
  })

  test('survives the trip from the card to the list and closes when the card is left', async ({
    page,
  }) => {
    await tile(page, 2).hover()
    const choice = sizeChoice(page)
    await expect(choice).toBeVisible()
    const card = await box(tile(page, 2))
    const panel = await box(choice)

    // The distance between the card and its panel is crossed, not avoided: the panel does
    // not decide that the card was left in the middle of the trip.
    await page.mouse.move(panel.x + panel.width / 2, card.y + card.height + 4)
    await expect(choice).toBeVisible()
    await choice.click()
    await sizeRow(page, 100).hover()
    await expect(page.getByRole('listbox')).toBeVisible()

    // A real way out closes it — but after the moment it gives the cursor on its way out.
    await page.mouse.move(4, 4)
    await page.waitForTimeout(60)
    await expect(choice).toBeVisible()
    await expect(choice).toBeHidden()
  })

  test('adds the size that was chosen, not the price the card was showing', async ({ page }) => {
    await tile(page, 2).hover()
    await sizeChoice(page).click()
    await sizeRow(page, 100).click()
    await addButton(page).click()

    // The chosen SKU is what lands in the header badge — the tile price was never involved.
    await expect(page.getByRole('link', { name: /Корзина/ }).first()).toContainText(
      '1 товар в корзине',
    )
    await page.goto('/cart')
    await expect(page.getByText('Арома 2', { exact: true })).toBeVisible()
    await expect(page.getByText('100 мл', { exact: true })).toBeVisible()
  })

  test('gives no panel to a card that cannot be bought', async ({ page }) => {
    // p-7 is the out-of-stock product of the set: the card stays, the offer does not.
    await tile(page, 7).hover()

    await expect(addButton(page)).toHaveCount(0)
    await expect(sizeChoice(page)).toHaveCount(0)
    // The card is still a way to the product page, which explains the situation.
    await expect(tile(page, 7)).toBeVisible()
  })

  // A fade is a nicety, never a gate. With motion turned down the panel and its size list still
  // have to open, stay reachable and add — content does not hide behind an animation the
  // customer asked not to run.
  test.describe('with motion turned down', () => {
    test.use({ reducedMotion: 'reduce' })

    test('opens the panel and its size list without a fade, and still adds', async ({ page }) => {
      const card = await tile(page, 2).boundingBox()
      expect(card).not.toBeNull()
      await page.mouse.move(card!.x + card!.width / 2, card!.y + card!.height / 2)

      await expect(sizeChoice(page)).toBeVisible()
      // Motion turned down means nothing is being timed: the pop-up is simply there, at full
      // opacity, on the frame it appears.
      const panel = await fadeState(page, 'div.fade-pop')
      expect(panel).not.toBeNull()
      expect(panel!.opacity).toBe(1)
      expect(panel!.seconds).toBeLessThan(0.01)

      await sizeChoice(page).click()
      await expect(sizeRow(page, 30)).toHaveAttribute('aria-selected', 'true')
      const list = await fadeState(page, '[role="listbox"]')
      expect(list).not.toBeNull()
      expect(list!.opacity).toBe(1)
      expect(list!.seconds).toBeLessThan(0.01)

      await addButton(page).click()
      await expect(page.getByRole('link', { name: /Корзина/ }).first()).toContainText(
        '1 товар в корзине',
      )
    })
  })
})
