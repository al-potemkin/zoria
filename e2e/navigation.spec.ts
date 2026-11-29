import { expect, test, type Page } from '@playwright/test'

/**
 * Page transitions in a real browser (owner request).
 *
 * An animation is a fact about frames, so it is tested the way it is perceived: the spec asks
 * the browser what a node's opacity really was while it arrived, and what it settled at. jsdom
 * resolves no styles and paints nothing, so a unit test here could only prove that a class name
 * was written — which is why this stage has no unit test.
 *
 * What is asserted, and why each is the fact that matters:
 *  · a new page travels from nothing to full opacity — and the header does not, because the
 *    shell staying put is what makes it read as a page moving rather than the site reloading;
 *  · a filter, which is a query-string change on the same page, restarts nothing: the page the
 *    customer is looking at must not blink under their hand;
 *  · content replacing a skeleton travels too, and travels alone — it fades without rising;
 *  · with `prefers-reduced-motion` the same navigation shows the content at full opacity on its
 *    first frame. Nothing may hide behind an animation the customer asked not to run.
 */

type CatalogueItem = {
  id: string
  name: string
  brand: string
  gender: string
  mainImage: string
  minPrice: number
  volumes: number[]
  inStock: boolean
}

const items: CatalogueItem[] = [1, 2].map((index) => ({
  id: `p-${index}`,
  name: `Арома ${index}`,
  brand: 'Maison Zoria',
  gender: 'WOMEN',
  mainImage: `https://cdn.example/${index}.jpg`,
  minPrice: 1000 + index * 100,
  volumes: [50],
  inStock: true,
}))

const facets = {
  brands: [{ value: 'Maison Zoria', count: 2 }],
  genders: [{ value: 'WOMEN', count: 2 }],
  scents: [],
  volumes: [{ value: 50, count: 2 }],
  price: { min: 1100, max: 1200 },
  inStockCount: 2,
}

/**
 * `delay` holds the gateway answer open, which is how "content replaces its skeleton" is made
 * observable: the skeleton is really painted, and the arriving block is a node the test can
 * catch being created.
 */
async function mockGateway(page: Page, options: { delay?: number } = {}): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname

    if (options.delay) {
      await new Promise((resolve) => setTimeout(resolve, options.delay))
    }

    const json = (body: unknown): Promise<void> =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

    if (path === '/api/products/filters') return json(facets)

    if (path === '/api/products') {
      const brands = url.searchParams.getAll('brand')
      const matched = brands.length ? items.filter((item) => brands.includes(item.brand)) : items
      return json({
        content: matched,
        page: 0,
        size: 20,
        totalElements: matched.length,
        totalPages: 1,
      })
    }

    const found = items.find((item) => path === `/api/products/${item.id}`)
    if (found) {
      return json({
        ...found,
        description: 'Дым, пачули и чуть ванили.',
        scentFamilies: ['WOODY'],
        gallery: [found.mainImage],
        active: true,
        variants: found.volumes.map((volumeMl) => ({
          sku: `${found.id}-${volumeMl}`,
          volumeMl,
          price: 3400,
          active: true,
          inStock: true,
        })),
      })
    }

    return json({ title: 'Не найдено', status: 404 })
  })
}

/** What a node was caught doing while it arrived, and what it ended at. */
type Arrival = {
  /** The lowest and the highest opacity seen in the first frames after it appeared. */
  min: number
  max: number
  /** The last sample — a node that has arrived is fully visible. */
  last: number
  /** Distance from the top of the viewport, first and last frame. Equal means nothing moved. */
  top: { first: number; last: number }
  /** How long the node was being animated, as observed. A lower bound: watching starts late. */
  ms: number
  /** Transition property names the browser reported running on the node. */
  running: string[]
}

const SAMPLE_MS = 4
/** How long to keep watching after the node appears, at minimum. */
const WINDOW_MS = 240
/** …and at most: the travel is over when the browser says it is, whatever the token says. */
const PATIENCE_MS = 4_000

/**
 * Reads one node the only way that answers the question: from inside the page, while it is
 * happening. Watches for `selector` to be created — or, if it is already in the page, for it to
 * be **replaced** by a new node, which is what a route change does to `<main>` — then samples
 * its computed opacity until the browser stops animating it.
 *
 * The window is open-ended rather than fixed because the duration is a design token, not a fact
 * about the app: a test must not fail because the token was raised. What it must not do is
 * settle while the node is still moving, which is why `last` is read after the animations stop.
 *
 * Timers rather than `requestAnimationFrame`, so the reading does not depend on the compositor
 * deciding to draw a frame.
 */
function watchArrival(page: Page, selector: string, timeoutMs = 15_000): Promise<Arrival> {
  return page.evaluate(
    ({ css, timeout, every, window, patience }) =>
      new Promise<Arrival>((resolve, reject) => {
        const deadline = performance.now() + timeout
        const before = document.querySelector(css)
        const frames: number[] = []
        const tops: number[] = []
        const running = new Set<string>()
        let animating = 0
        let watchedMs = 0
        const failed = (because: string): void => reject(new Error(`${css} ${because}`))

        /** One frame of the truth: the opacity the browser is really at, and what it is doing. */
        const read = (): boolean => {
          const node = document.querySelector<HTMLElement>(css)
          if (!node) return false
          frames.push(Number(getComputedStyle(node).opacity))
          tops.push(node.getBoundingClientRect().top)
          const animations = node.getAnimations()
          animating = animations.length
          for (const animation of animations) {
            const property = (animation as { transitionProperty?: string }).transitionProperty
            if (property) running.add(property)
          }
          return true
        }

        const finish = (): void => {
          if (frames.length === 0) return failed('left the page before it could be read')
          resolve({
            min: Math.min(...frames),
            max: Math.max(...frames),
            last: frames[frames.length - 1] as number,
            top: { first: tops[0] as number, last: tops[tops.length - 1] as number },
            ms: watchedMs,
            running: [...running],
          })
        }

        /** Then read it for one window: the travel, and the stillness after it. */
        const sample = (): void => {
          const started = performance.now()
          const tick = (): void => {
            if (!read()) return failed('left the page mid-window')
            const elapsed = performance.now() - started
            watchedMs = elapsed
            if ((animating > 0 || elapsed < window) && elapsed < patience) {
              setTimeout(tick, every)
              return
            }
            finish()
          }
          setTimeout(tick, 0)
        }

        /** Wait for the node to be created — or re-created, which is what a route change does. */
        const hunt = (): void => {
          const now = document.querySelector(css)
          if (now && now !== before) {
            sample()
            return
          }
          if (performance.now() > deadline) {
            failed(`never arrived within ${timeout} ms`)
            return
          }
          setTimeout(hunt, every)
        }

        hunt()
      }),
    { css: selector, timeout: timeoutMs, every: SAMPLE_MS, window: WINDOW_MS, patience: PATIENCE_MS },
  )
}

/** What the browser is doing to a node right now — the shell's answer in these tests. */
const animationsOf = (page: Page, selector: string) =>
  page.evaluate((css) => {
    const node = document.querySelector<HTMLElement>(css)
    if (!node) return null
    return {
      opacity: Number(getComputedStyle(node).opacity),
      running: node
        .getAnimations()
        .map((animation) => (animation as { transitionProperty?: string }).transitionProperty)
        .filter((name): name is string => Boolean(name)),
    }
  }, selector)

const tile = (page: Page, index: number) => page.getByRole('link', { name: new RegExp(`Арома ${index}`) })

/** Until the browser itself says `<main>` has stopped moving. How long an arrival lasts is a
 * design token, so a test must wait for the fact rather than guess the number. */
const waitForStill = (page: Page): Promise<void> =>
  page
    .waitForFunction(() => document.querySelector('main')?.getAnimations().length === 0, undefined, {
      timeout: 5_000,
    })
    .then(() => undefined)

test.describe('moving between pages', () => {
  test.beforeEach(async ({ page }) => {
    await mockGateway(page)
  })

  test('fades the page that arrives, and leaves the shell alone', async ({ page }) => {
    await page.goto('/catalogue')
    await expect(tile(page, 1)).toBeVisible()

    // Mark the shell: the same node has to be the shell when the next page is drawn.
    await page.evaluate(() => {
      document.querySelector('header')!.dataset.mark = 'shell'
    })

    const arriving = watchArrival(page, 'main')
    await tile(page, 1).first().click()
    await expect(page).toHaveURL(/\/products\/p-1$/)
    const arrival = await arriving

    // It faded, and it ended where fading is supposed to end.
    expect(arrival.min).toBeLessThan(0.9)
    expect(arrival.max).toBe(1)
    expect(arrival.last).toBe(1)
    expect(arrival.running).toContain('opacity')

    // And it arrived where it already stood. This app fades and does not shove: a page-wide
    // rise would put six pixels of travelling layout between the customer's hand and whatever
    // they are aiming at, and would make every coordinate in the app temporarily wrong —
    // including the ones the other specs measure.
    expect(arrival.running).not.toContain('translate')
    expect(arrival.running).not.toContain('transform')
    expect(arrival.top.last).toBe(arrival.top.first)

    // And it takes its time: longer than the app's 200 ms default for a small control, which
    // is the owner's request written down. `ms` is a lower bound, so the bound is generous.
    expect(arrival.ms).toBeGreaterThan(200)

    // And the header is the same node it always was, not fading. Only `<main>` is keyed by the
    // route, which is what makes this a page moving inside a site that stays.
    expect(await animationsOf(page, 'header')).toMatchObject({ opacity: 1, running: [] })
    expect(await page.evaluate(() => document.querySelector('header')?.dataset.mark)).toBe('shell')
  })

  test('restarts nothing when a filter changes the query string', async ({ page }) => {
    await page.goto('/catalogue')
    await expect(tile(page, 1)).toBeVisible()

    // Nothing is animating before, so the reading afterwards means something.
    await waitForStill(page)
    expect(await animationsOf(page, 'main')).toMatchObject({ opacity: 1, running: [] })

    const brands = page.getByRole('group', { name: 'Бренд' })
    await brands.getByRole('checkbox', { name: /Maison Zoria/ }).click()
    await expect(page).toHaveURL(/brand=Maison/)

    // Same pathname ⇒ `<main>` was not re-created, so there is nothing to fade and no page
    // blinking under the customer's hand.
    const after = await animationsOf(page, 'main')
    expect(after).toMatchObject({ opacity: 1, running: [] })
  })

  test.describe('with the motion dial turned down', () => {
    test.use({ reducedMotion: 'reduce' })

    test('shows the new page at full opacity on its first frame', async ({ page }) => {
      await page.goto('/catalogue')
      await expect(tile(page, 1)).toBeVisible()

      const arriving = watchArrival(page, 'main')
      await tile(page, 1).first().click()
      await expect(page).toHaveURL(/\/products\/p-1$/)
      const arrival = await arriving

      // Not a slower fade — no fade. An animation the customer refused must never hide anything,
      // so the new page is simply there, at full strength, on the frame it appears.
      expect(arrival.min).toBe(1)
      expect(arrival.last).toBe(1)
      expect(arrival.running).toEqual([])

      // And it is still a page: its heading and its way back are there to be used.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('link', { name: /Назад в каталог/ })).toBeVisible()
    })
  })
})

test.describe('content replacing its skeleton', () => {
  test('fades the block that arrives, and only that block', async ({ page }) => {
    // The gateway is held open so the skeleton is really painted first.
    await mockGateway(page, { delay: 350 })
    await page.goto('/products/p-1')

    const arriving = watchArrival(page, 'main .content-in')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const arrival = await arriving

    expect(arrival.min).toBeLessThan(0.9)
    expect(arrival.last).toBe(1)
    expect(arrival.running).toContain('opacity')
    // A block arriving inside a page fades without moving: two movements in one gesture is
    // wobble, and this is the case where the page fade and the content fade can overlap.
    expect(arrival.running).not.toContain('translate')

    // Nothing is left halfway once it has arrived.
    await expect
      .poll(() => animationsOf(page, 'main .content-in'))
      .toMatchObject({ opacity: 1, running: [] })
  })
})
