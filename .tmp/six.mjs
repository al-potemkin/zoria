import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 25 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800, createdAt: '2026-03-01T10:00:00Z' }))

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await ctx.addInitScript(() => localStorage.setItem('debug-roles', 'PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER'))
const page = await ctx.newPage()
const reqs = []
await page.route('**/api/**', (route) => {
  const url = new URL(route.request().url())
  const p = url.pathname
  if (p === '/api/order') reqs.push(url.search)
  const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
  if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '1' } })
  if (p === '/api/order') return json({ content: orders.slice(0, 20), page: 0, size: 20, totalElements: 25, totalPages: 2 })
  return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
})

const state = (page) => page.evaluate(() => {
  const ul = document.querySelector('section:has(h2#account-history) ul')
  if (!ul) return { rows: 0 }
  const box = ul.getBoundingClientRect()
  const lis = [...ul.querySelectorAll('li')]
  const visible = lis.filter((li) => { const b = li.getBoundingClientRect(); return b.top >= box.top - 1 && b.bottom <= box.bottom + 1 })
  const style = getComputedStyle(ul)
  return {
    winY: Math.round(scrollY),
    winMax: document.documentElement.scrollHeight - innerHeight,
    listH: Math.round(box.height),
    listY: Math.round(ul.scrollTop),
    listMax: Math.round(ul.scrollHeight - ul.clientHeight),
    rows: lis.length,
    wholeRows: visible.length,
    rowH: lis.length ? Math.round(lis[0].getBoundingClientRect().height) : null,
    overflowX: style.overflowX,
    hasHScroll: ul.scrollWidth > ul.clientWidth + 1,
    bleed: lis.length ? Math.round(lis[0].querySelector('a').getBoundingClientRect().left - box.left) : null,
  }
})

await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
console.log('start          ', JSON.stringify(await state(page)))
const box = await page.locator('section:has(h2#account-history) ul').boundingBox()
await page.mouse.move(640, box.y + 200)
await page.mouse.wheel(0, 400)
await page.waitForTimeout(400)
console.log('wheel on list  ', JSON.stringify(await state(page)))
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(250) }
console.log('wheel to end   ', JSON.stringify(await state(page)), 'requests:', JSON.stringify(reqs))
await page.waitForTimeout(500)
console.log('after 2nd page ', JSON.stringify(await state(page)))
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 600); await page.waitForTimeout(200) }
console.log('at the bottom  ', JSON.stringify(await state(page)), 'requests:', JSON.stringify(reqs))
await page.mouse.wheel(0, 600)
await page.waitForTimeout(400)
console.log('one more flick ', JSON.stringify(await state(page)))
await page.screenshot({ path: '.tmp/six-cabinet.png' })

// separator width on the panels
for (const path of ['/account', '/account/manage/products', '/account/manage/stock', '/account/manage/orders']) {
  for (const width of [1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(350)
    const m = await page.evaluate(() => {
      const h1 = document.querySelector('main h1')
      const rule = getComputedStyle(h1).borderBottomWidth !== '0px' ? h1 : h1.parentElement
      const rb = rule.getBoundingClientRect()
      const main = document.querySelector('main').getBoundingClientRect()
      const cs = getComputedStyle(rule)
      return { el: rule.tagName, w: Math.round(rb.width), mainW: Math.round(main.width), left: Math.round(rb.left - main.left), right: Math.round(main.right - rb.right), color: cs.borderBottomColor, style: cs.borderBottomStyle, width2: cs.borderBottomWidth, pb: cs.paddingBottom }
    })
    console.log(`${path} @${width}`, JSON.stringify(m))
  }
}
await browser.close()
