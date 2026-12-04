import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const orders = Array.from({ length: 45 }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800 + i, createdAt: '2026-03-01T10:00:00Z' }))
const browser = await chromium.launch()
for (const width of [1280, 768, 375]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } })
  await ctx.addInitScript(() => localStorage.setItem('debug-roles', ''))
  const page = await ctx.newPage()
  const reqs = []
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname
    if (p === '/api/order') reqs.push(url.search.replace(/^\?/, ''))
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
    if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '1' } })
    if (p === '/api/order') {
      const n = Number(url.searchParams.get('page') ?? '0')
      const size = 20
      return json({ content: orders.slice(n * size, n * size + size), page: n, size, totalElements: orders.length, totalPages: Math.ceil(orders.length / size) })
    }
    return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  })
  await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const geo = () => page.evaluate(() => {
    const ul = document.querySelector('section:has(h2#account-history) ul')
    const box = ul.getBoundingClientRect()
    const cs = getComputedStyle(ul)
    const lis = [...ul.querySelectorAll('li')]
    const inBox = lis.filter((li) => { const b = li.getBoundingClientRect(); return b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5 })
    return {
      clientH: ul.clientHeight, rows: lis.length, whole: inBox.length,
      rowHeights: lis.slice(0, 4).map((li) => +li.getBoundingClientRect().height.toFixed(2)),
      firstTop: +(lis[0].getBoundingClientRect().top - box.top).toFixed(2),
      sixthBottom: lis[5] ? +(lis[5].getBoundingClientRect().bottom - box.top).toFixed(2) : null,
      padTop: cs.paddingTop, scrollH: ul.scrollHeight, clientW: ul.clientWidth, scrollW: ul.scrollWidth,
      winY: Math.round(scrollY), winMax: document.documentElement.scrollHeight - innerHeight,
      listY: Math.round(ul.scrollTop), listMax: Math.round(ul.scrollHeight - ul.clientHeight),
    }
  })
  console.log(`\n@${width} start      `, JSON.stringify(await geo()))
  const box = await page.locator('section:has(h2#account-history) ul').boundingBox()
  await page.mouse.move(Math.round(width / 2), Math.round(box.y + box.height / 2))
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(150) }
  await page.waitForTimeout(600)
  console.log(`@${width} deep in list `, JSON.stringify(await geo()), 'reqs', JSON.stringify(reqs))
  for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 800); await page.waitForTimeout(150) }
  await page.waitForTimeout(800)
  console.log(`@${width} at bottom  `, JSON.stringify(await geo()), 'reqs', JSON.stringify(reqs))
  await page.mouse.wheel(0, 600); await page.waitForTimeout(400)
  console.log(`@${width} +1 flick   `, JSON.stringify(await geo()))
  await page.screenshot({ path: `.tmp/six-${width}.png`, fullPage: false })
  await ctx.close()
}
await browser.close()
