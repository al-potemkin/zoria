import { expect, test } from '@playwright/test'

const VIEWPORTS = [
  { name: 'mobile 375', width: 375, height: 667 },
  { name: 'tablet 768', width: 768, height: 1024 },
  { name: 'desktop 1280', width: 1280, height: 900 },
]

// F1 proves the shell at three widths. Feature-level E2E coverage arrives in F11.
for (const viewport of VIEWPORTS) {
  test.describe(`shell at ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('renders with tokens, landmarks and no horizontal overflow', async ({ page }) => {
      await page.goto('/')

      await expect(page.locator('main h1')).toBeVisible()
      if (viewport.width >= 768) {
        await expect(
          page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Каталог' }),
        ).toBeVisible()
      } else {
        // Below md the links collapse into the menu button.
        await expect(page.locator('button[aria-controls="mobile-menu"]')).toBeVisible()
        await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeHidden()
      }
      // One centred line: the brand and the year. Nothing else may live down here — the
      // header already owns the navigation and the tagline.
      const footer = page.locator('footer')
      expect((await footer.textContent())?.replace(/\s+/g, ' ').trim()).toBe(
        `ZORIA · ${new Date().getFullYear()}`,
      )
      expect(await footer.locator('a').count()).toBe(0)

      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        landmarks: ['header', 'nav', 'main', 'footer'].filter((s) => document.querySelector(s)).length,
        headingFont: getComputedStyle(document.querySelector('main h1')!).fontFamily,
        bodyFont: getComputedStyle(document.body).fontFamily,
        bodyColour: getComputedStyle(document.body).color,
        backgroundColour: getComputedStyle(document.body).backgroundColor,
      }))

      expect(layout.overflow).toBe(0)
      expect(layout.landmarks).toBe(4)
      expect(layout.headingFont).toContain('Cormorant Garamond')
      expect(layout.bodyFont).toContain('Inter')
      // Design tokens: ink on ivory.
      expect(layout.bodyColour).toBe('rgb(43, 38, 34)')
      expect(layout.backgroundColour).toBe('rgb(250, 246, 238)')
    })

    test('stretches the header across the viewport and keeps the footer to one short line', async ({
      page,
    }) => {
      await page.goto('/')

      const bands = await page.evaluate(() => {
        const header = document.querySelector('header')!
        const inner = header.firstElementChild as HTMLElement
        const footer = document.querySelector('footer')!
        const line = footer.querySelector('p')!
        return {
          viewport: document.documentElement.clientWidth,
          headerContent: Math.round(inner.getBoundingClientRect().width),
          footerHeight: Math.round(footer.getBoundingClientRect().height),
          line: Math.round(line.getBoundingClientRect().height),
        }
      })

      // The header's content runs from edge to edge of the band — brand far left, actions far
      // right — so the line reads as long as the screen. Pages keep their own narrower measure.
      expect(Math.abs(bands.headerContent - bands.viewport)).toBeLessThanOrEqual(1)

      // The footer is one line of type and a small even padding around it, nothing more.
      expect(bands.footerHeight).toBeLessThanOrEqual(bands.line + 44)
    })

    test('navigates to the catalogue and shows the loading state', async ({ page }) => {
      // The catalogue became data-driven in F3: hold the gateway briefly so the loading
      // state is observable. What the catalogue does with real data is covered in
      // catalogue.spec.ts, which keeps the assertions about the contract.
      await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600))
        return route.fulfill({ json: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } })
      })

      await page.goto('/')
      await page.getByRole('link', { name: 'Смотреть каталог' }).click()

      await expect(page).toHaveURL(/\/catalogue$/)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Каталог')
      await expect(page.locator('[aria-busy="true"] [data-testid="skeleton"]').first()).toBeVisible()
    })
  })
}

test.describe('mobile 375', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  test('menu button opens and closes the navigation', async ({ page }) => {
    await page.goto('/')
    // Selected by aria-controls: its accessible name changes with the open state.
    const button = page.locator('button[aria-controls="mobile-menu"]')
    const menu = page.locator('#mobile-menu')

    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(button).toHaveAttribute('aria-label', 'Открыть меню')
    // Closed: the panel is animated with grid rows, so its links stay in the DOM and
    // `inert` is what keeps them out of the tab order and the accessibility tree.
    await expect(menu).toHaveJSProperty('inert', true)

    await button.click()
    await expect(menu.getByRole('link', { name: 'Каталог' })).toBeVisible()
    await expect(menu).toHaveJSProperty('inert', false)
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(button).toHaveAttribute('aria-label', 'Закрыть меню')

    await page.keyboard.press('Escape')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(menu).toHaveJSProperty('inert', true)
  })

  test('focus skips the closed menu panel', async ({ page }) => {
    await page.goto('/')
    await page.locator('button[aria-controls="mobile-menu"]').focus()
    await page.keyboard.press('Tab')

    const landedInsideMenu = await page.evaluate(
      () => document.activeElement?.closest('#mobile-menu') !== null,
    )
    expect(landedInsideMenu).toBe(false)
  })

  test('unknown route shows the Russian 404 page', async ({ page }) => {
    await page.goto('/nope')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Страница не найдена')
    await expect(page.getByRole('link', { name: 'Вернуться в каталог' })).toBeVisible()
  })
})
