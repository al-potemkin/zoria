import { expect, test, type Page } from '@playwright/test'

/**
 * The two test-build wallpapers (owner request): the home page and the catalogue page.
 *
 * The valuable assertion is the boring one — the file is really served. A background image that
 * 404s is invisible: the page looks like a page, only without the picture, and nobody notices
 * until the design review. So each test waits for the browser's own request for the asset and
 * reads its status, then checks what the layer is set to.
 *
 * `src/lib/page-backgrounds.ts` is the whole feature; deleting it and the two `background`
 * props that read it takes these tests with it.
 */

const HOME_FILE = 'main_page_background.png'
const CATALOGUE_FILE = 'catalog_page_background.png'

const layer = (page: Page) => page.getByTestId('page-background')

async function mockGateway(page: Page): Promise<void> {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const json = (body: unknown): Promise<void> =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

    const items = [1, 2].map((index) => ({
      id: `p-${index}`,
      name: `Арома ${index}`,
      brand: 'Maison Zoria',
      gender: 'WOMEN',
      mainImage: `https://cdn.example/${index}.jpg`,
      minPrice: 1000 + index * 100,
      volumes: [50],
      inStock: true,
    }))

    if (path === '/api/products/filters') {
      return json({
        brands: [{ value: 'Maison Zoria', count: 2 }],
        genders: [{ value: 'WOMEN', count: 2 }],
        scents: [],
        volumes: [{ value: 50, count: 2 }],
        price: { min: 1100, max: 1200 },
        inStockCount: 2,
      })
    }

    if (path === '/api/products') {
      return json({
        content: items,
        page: 0,
        size: 20,
        totalElements: items.length,
        totalPages: 1,
      })
    }

    return json({ title: 'Не найдено', status: 404 })
  })
}

/** Loads `path` and returns the status the browser got for `file`. */
async function backgroundResponse(page: Page, path: string, file: string): Promise<number> {
  const requested = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(`/images/${file}`),
  )
  await page.goto(path)
  return (await requested).status()
}

/** The `url(…)` the layer was actually given, resolved by the browser. */
const backgroundImageOf = (page: Page) =>
  layer(page)
    .first()
    .evaluate((node) => getComputedStyle(node as HTMLElement).backgroundImage)

test.describe('page backgrounds', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('is the picture the owner gave, behind the main page', async ({ page }) => {
    expect(await backgroundResponse(page, '/', HOME_FILE)).toBe(200)

    await expect(layer(page).first()).toBeVisible()
    expect(await backgroundImageOf(page)).toContain(HOME_FILE)
  })

  test('is the picture the owner gave, behind the catalogue page', async ({ page }) => {
    expect(await backgroundResponse(page, '/catalogue', CATALOGUE_FILE)).toBe(200)

    await expect(layer(page).first()).toBeVisible()
    expect(await backgroundImageOf(page)).toContain(CATALOGUE_FILE)
  })

  test('is set to cover the viewport and to stay out of the way', async ({ page }) => {
    await page.goto('/catalogue')
    const plate = layer(page).first()
    await expect(plate).toBeVisible()

    const style = await plate.evaluate((node) => {
      const css = getComputedStyle(node)
      const box = node.getBoundingClientRect()
      return {
        hidden: node.getAttribute('aria-hidden'),
        size: css.backgroundSize,
        position: css.position,
        z: css.zIndex,
        covers:
          Math.round(box.width) === Math.round(window.innerWidth) &&
          Math.round(box.height) === Math.round(window.innerHeight),
        // A background must not steal a click from anything above it.
        pointerEvents: css.pointerEvents,
      }
    })

    expect(style).toMatchObject({
      hidden: 'true',
      size: 'cover',
      position: 'fixed',
      covers: true,
    })
    expect(Number(style.z)).toBeLessThan(0)

    // Nothing sticks out to the right because of it.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0)
  })

  test('has nothing opaque between it and the page canvas', async ({ page }) => {
    // A `fixed … -z-10` layer is only a background if nothing paints over it. The one surface
    // it is allowed to sit on is the page canvas: `body`'s colour is propagated to the canvas
    // and painted below everything else, which is exactly where a wallpaper belongs.
    await page.goto('/')

    const blockers = await page.evaluate(() => {
      const plate = document.querySelector<HTMLElement>('[data-testid="page-background"]')
      if (!plate) return ['the layer is not in the page at all']

      const found: string[] = []
      for (let node = plate.parentElement; node; node = node.parentElement) {
        const style = getComputedStyle(node)
        const paints =
          !/rgba\(0, 0, 0, 0\)|transparent/.test(style.backgroundColor) ||
          style.backgroundImage !== 'none'
        const isCanvas = node.tagName === 'BODY' || node.tagName === 'HTML'
        if (paints && !isCanvas) found.push(`${node.tagName}.${node.className}`)
      }
      return found
    })

    expect(blockers).toEqual([])
  })

  test('is only on those two pages', async ({ page }) => {
    await page.goto('/cart')
    await expect(layer(page)).toHaveCount(0)
  })
})
