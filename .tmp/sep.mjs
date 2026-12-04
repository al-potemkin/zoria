import { chromium } from 'playwright'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } })
await ctx.addInitScript(() => localStorage.setItem('debug-roles', 'PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER'))
const page = await ctx.newPage()
await page.route('**/api/**', (route) => {
  const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
  const p = new URL(route.request().url()).pathname
  if (p.startsWith('/api/products') && route.request().method() === 'GET' && !p.includes('variants')) return json({ content: [{ id: 'p1', name: 'Feu Sauvage', brand: 'ZORIA', gender: 'UNISEX', scentFamilies: ['woody'], mainImage: '', minPrice: 2400, volumes: [50], inStock: true, active: true }], page: 0, size: 20, totalElements: 1, totalPages: 1 })
  if (p === '/api/order/manage') return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  if (p === '/api/inventory/stock') return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
})
for (const path of ['/account/manage/products', '/account/manage/stock', '/account/manage/orders']) {
  await page.goto('http://localhost:5199' + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const m = await page.evaluate(() => {
    const h1 = document.querySelector('main h1')
    const rule = h1.parentElement
    const rb = rule.getBoundingClientRect()
    const tabs = [...rule.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().bottom))
    return { text: h1.textContent, ruleW: Math.round(rb.width), ruleBottom: Math.round(rb.bottom), tabBottoms: tabs, gap: tabs.length ? Math.round(rb.bottom - Math.max(...tabs)) : null }
  })
  console.log(path, JSON.stringify(m))
  await page.screenshot({ path: `.tmp/sep${path.replace(/\//g, '-')}.png`, clip: { x: 0, y: 0, width: 1280, height: 260 } })
}
await page.setViewportSize({ width: 375, height: 740 })
await page.goto('http://localhost:5199/account/manage/stock', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
console.log('375 stock', JSON.stringify(await page.evaluate(() => { const rule = document.querySelector('main h1').parentElement; return { w: Math.round(rule.getBoundingClientRect().width), tabs: rule.querySelectorAll('a').length } })))
await browser.close()
