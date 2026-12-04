import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 25 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800, createdAt: '2026-03-01T10:00:00Z' }))
const at = (page) =>
  page.evaluate(() => {
    const ul = document.querySelector('section:has(h2#account-history) ul')
    return {
      winY: Math.round(scrollY),
      winMax: document.documentElement.scrollHeight - innerHeight,
      listTop: ul ? Math.round(ul.getBoundingClientRect().top) : null,
      listY: ul ? Math.round(ul.scrollTop) : null,
      listMax: ul ? Math.round(ul.scrollHeight - ul.clientHeight) : null,
      rows: document.querySelectorAll('section:has(h2#account-history) ul li').length,
    }
  })
const browser = await chromium.launch()
for (const [label, roles] of [['manager', 'PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER'], ['customer', '']]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript((r) => localStorage.setItem('debug-roles', r), roles)
  const page = await ctx.newPage()
  await page.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
    if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '1' } })
    if (p === '/api/order') return json({ content: orders.slice(0, 20), page: 0, size: 20, totalElements: 25, totalPages: 2 })
    return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  })
  await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const box = await page.locator('section:has(h2#account-history) ul').first().boundingBox()
  console.log(`\n[${label}] list box y=${Math.round(box.y)} h=${Math.round(box.height)}`)
  console.log(`[${label}] start          ${JSON.stringify(await at(page))}`)
  await page.mouse.move(640, box.y + 150)
  await page.mouse.wheel(0, 500)
  await page.waitForTimeout(400)
  console.log(`[${label}] wheel ON list  ${JSON.stringify(await at(page))}`)
  await page.mouse.move(640, box.y + box.height + 60)
  await page.mouse.wheel(0, 500)
  await page.waitForTimeout(400)
  console.log(`[${label}] wheel BELOW it ${JSON.stringify(await at(page))}`)
  await page.mouse.move(640, 200)
  await page.mouse.wheel(0, 800)
  await page.waitForTimeout(400)
  console.log(`[${label}] wheel ABOVE it ${JSON.stringify(await at(page))}`)
  // scroll the list to its end, then keep the wheel there
  await page.mouse.move(640, box.y + 150)
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(120) }
  await page.waitForTimeout(600)
  console.log(`[${label}] list at end    ${JSON.stringify(await at(page))}`)
  await page.screenshot({ path: `.tmp/scroll-${label}.png` })
  await ctx.close()
}
await browser.close()
