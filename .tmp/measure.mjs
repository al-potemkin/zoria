import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 25 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800, createdAt: '2026-03-01T10:00:00Z' }))
const localStorage_get = () => false
const browser = await chromium.launch()
for (const roles of ['PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER', '']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript((r) => { localStorage.setItem('debug-roles', r); if (!r) localStorage.setItem('debug-anonymous','') }, roles)
  const page = await ctx.newPage()
  await page.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
    if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'х', postalCode: '1' } })
    if (p === '/api/order') return json({ content: orders.slice(0, 20), page: 0, size: 20, totalElements: 25, totalPages: 2 })
    return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  })
  await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const r = await page.evaluate(() => {
    const ul = document.querySelector('ul')
    const cs = getComputedStyle(ul)
    const cards = [...document.querySelectorAll('section')].map((s) => Math.round(s.getBoundingClientRect().height))
    return {
      who: 'x',
      docScrollH: document.documentElement.scrollHeight,
      inner: window.innerHeight,
      list: { clientH: ul.clientHeight, scrollH: ul.scrollHeight, maxH: cs.maxHeight, overflowY: cs.overflowY, overscroll: cs.overscrollBehaviorY },
      sectionHeights: cards,
      managerSection: document.body.innerText.includes('Управление'),
    }
  })
  console.log(JSON.stringify(r))
  await ctx.close()
}
await browser.close()
