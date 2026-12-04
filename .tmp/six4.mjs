import { chromium } from 'playwright'
const ORIGIN = 'http://localhost:5199'
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: `order-${i}`, status: 'PAID', totalAmount: 1800 + i, createdAt: '2026-03-01T10:00:00Z' }))
const TOTAL = 45
const browser = await chromium.launch()

async function session(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } })
  await ctx.addInitScript(() => localStorage.setItem('debug-roles', ''))
  const page = await ctx.newPage()
  const reqs = []
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url()); const p = url.pathname
    if (p === '/api/order') reqs.push(url.searchParams.get('page'))
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) })
    if (p === '/api/users/me') return json({ firstName: 'Іван', lastName: 'Коваленко', email: 'i@e.com', phone: '+380501234567', address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '1' } })
    if (p === '/api/order') { const n = Number(url.searchParams.get('page') ?? '0'); return json({ content: mk(TOTAL).slice(n * 20, n * 20 + 20), page: n, size: 20, totalElements: TOTAL, totalPages: Math.ceil(TOTAL / 20) }) }
    return json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  })
  await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  return { page, reqs }
}

const st = (page) => page.evaluate(() => {
  const ul = document.querySelector('section:has(h2#account-history) ul')
  const box = ul.getBoundingClientRect()
  const lis = [...ul.querySelectorAll('li')]
  const whole = lis.filter((li) => { const b = li.getBoundingClientRect(); return b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5 }).length
  const sliver = lis[whole] ? Math.round((box.bottom - lis[whole].getBoundingClientRect().top) * 100) / 100 : 0
  return { h: Math.round(box.height * 100) / 100, rows: lis.length, whole, sliverPx: sliver, listY: Math.round(ul.scrollTop), listMax: Math.round(ul.scrollHeight - ul.clientHeight), winY: Math.round(scrollY), winMax: document.documentElement.scrollHeight - innerHeight, hScroll: ul.scrollWidth - ul.clientWidth }
})

for (const [w, h] of [[1280, 900], [768, 900], [375, 740]]) {
  const { page, reqs } = await session(w, h)
  // Put the whole region in the viewport so the wheel really lands on it.
  await page.evaluate(() => document.querySelector('section:has(h2#account-history) ul')?.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(300)
  console.log(`\n=== ${w}×${h} ===`)
  console.log('region        ', JSON.stringify(await st(page)))
  const box = await page.locator('section:has(h2#account-history) ul').boundingBox()
  const at = [Math.round(w / 2), Math.round(Math.min(box.y + box.height / 2, h - 40))]
  console.log('pointer at    ', JSON.stringify(at), 'element:', await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, at))
  await page.mouse.move(...at)
  await page.mouse.wheel(0, 300); await page.waitForTimeout(300)
  console.log('wheel 300     ', JSON.stringify(await st(page)))
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(200) }
  await page.waitForTimeout(500)
  console.log('wheel ×5 more ', JSON.stringify(await st(page)), 'pages:', JSON.stringify(reqs))
  // Drain every page through the DOM, then test what a flick does at the very end.
  for (let i = 0; i < 10; i++) {
    await page.locator('section:has(h2#account-history) ul').evaluate((ul) => { ul.scrollTop = ul.scrollHeight })
    await page.waitForTimeout(350)
  }
  console.log('all pages read', JSON.stringify(await st(page)), 'pages:', JSON.stringify(reqs))
  await page.mouse.wheel(0, 400); await page.waitForTimeout(350)
  console.log('flick past end', JSON.stringify(await st(page)))
  await page.screenshot({ path: `.tmp/six4-${w}.png` })
  await page.context().close()
}
await browser.close()
