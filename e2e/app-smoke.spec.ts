import { expect, test } from '@playwright/test'

// Minimal smoke check that the built app boots at all (F0 wiring: config, preview
// server, browser). The scenario suites from docs/requirements/frontend-requirements.md §4
// come in F11 and mock the gateway with route interception.
// Assertions are intentionally shell-level so they survive F1 replacing the placeholder page.
test('the app boots', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveTitle(/ZORIA/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(page.locator('#root')).toBeVisible()
  await expect(page.locator('#root')).not.toBeEmpty()
})
