import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 25 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800, createdAt: '2026-03-01T10:00:00Z' }))
const at = (page) =>
  page.evaluate(
    () =>
      JSON.stringify({
        windowY: Math.round(window.scrollY),
        windowMax: document.documentElement.scrollHeight - window.innerHeight,
        listTop: Math.round(document.querySelector('#account-history').nextElementSibling?.getBoundingClientRect().top ?? -1),
        listScrollTop: Math.round(document.querySelector('#account-history')?.nextElementSibling?.querySelector('ul')?.scrollTop ?? -1),
        listScrollMax: Math.round((document.querySelector('#account-history')?.nextElementSibling?.querySelector('ul')?.scrollHeight ?? 0) - (document.querySelector('#account-history')?.nextElementSibling?.querySelector('ul')?.clientHeight ?? 0)),
      }),
  )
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
  await page.waitForTimeout(400)
  const list = page.locator('section:has(h2#account-history) ul').first()
  const box = await list.boundingBox()
  console.log(`\n[${label}] box y=${Math.round(box.y)} h=${Math.round(box.height)}`)
  console.log(`[${label}] initial        ${await at(page)}`)
  await page.mouse.move(640, box.y + 100)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(500)
  console.log(`[${label}] wheel on list   ${await at(page)}`)
  await page.mouse.move(200, 700)
  await page.mouse.wheel(0, 1200)
  await page.waitForTimeout(500)
  console.log(`[${label}] wheel off list  ${await at(page)}`)
  const footer = await page.locator('footer').boundingBox()
  console.log(`[${label}] footer top=${Math.round(footer.y)} (viewport 900) ${await at(page)}`)
  await ctx.close()
}
await browser.close()
