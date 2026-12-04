import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 45 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800 + i, createdAt: '2026-03-01T10:00:00Z' }))
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await ctx.addInitScript(() => localStorage.setItem('debug-roles', ''))
const page = await ctx.newPage()
const reqs = []
await page.route('**/api/**', (route) => {
  const url = new URL(route.request().url()); const p = url.pathname
  if (p === '/api/order') reqs.push(url.search.replace(/^\?/, ''))
  const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
  if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '1' } })
  if (p === '/api/order') { const n = Number(url.searchParams.get('page') ?? '0'); return json({ content: orders.slice(n * 20, n * 20 + 20), page: n, size: 20, totalElements: orders.length, totalPages: Math.ceil(orders.length / 20) }) }
  return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
})
await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const box = await page.locator('section:has(h2#account-history) ul').boundingBox()
const x = 640, y = Math.round(box.y + box.height / 2)
console.log('ul box', JSON.stringify(box), 'wheel at', x, y)
console.log('elementFromPoint:', await page.evaluate(([px, py]) => { const el = document.elementFromPoint(px, py); return el ? `${el.tagName}.${el.className}`.slice(0, 120) : null }, [x, y]))
await page.mouse.move(x, y)
await page.mouse.wheel(0, 300); await page.waitForTimeout(400)
console.log('after wheel 300:', await page.evaluate(() => { const ul = document.querySelector('section:has(h2#account-history) ul'); return JSON.stringify({ listY: Math.round(ul.scrollTop), winY: Math.round(scrollY), rows: ul.querySelectorAll('li').length }) }))
await page.locator('section:has(h2#account-history) ul').evaluate((ul) => { ul.scrollTop = 10_000 })
await page.waitForTimeout(800)
console.log('after scrollTop=max:', await page.evaluate(() => { const ul = document.querySelector('section:has(h2#account-history) ul'); return JSON.stringify({ listY: Math.round(ul.scrollTop), listMax: Math.round(ul.scrollHeight - ul.clientHeight), winY: Math.round(scrollY), rows: ul.querySelectorAll('li').length }) }), 'reqs', JSON.stringify(reqs))
await page.mouse.wheel(0, 400); await page.waitForTimeout(400)
console.log('wheel at the end  :', await page.evaluate(() => { const ul = document.querySelector('section:has(h2#account-history) ul'); return JSON.stringify({ listY: Math.round(ul.scrollTop), listMax: Math.round(ul.scrollHeight - ul.clientHeight), winY: Math.round(scrollY), rows: ul.querySelectorAll('li').length }) }), 'reqs', JSON.stringify(reqs))
await page.mouse.wheel(0, 400); await page.waitForTimeout(400)
console.log('wheel past it     :', await page.evaluate(() => { const ul = document.querySelector('section:has(h2#account-history) ul'); return JSON.stringify({ listY: Math.round(ul.scrollTop), listMax: Math.round(ul.scrollHeight - ul.clientHeight), winY: Math.round(scrollY), rows: ul.querySelectorAll('li').length }) }), 'reqs', JSON.stringify(reqs))
await page.screenshot({ path: '.tmp/six-debug.png' })
await browser.close()
