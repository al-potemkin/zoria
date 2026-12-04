import { chromium } from 'playwright'

const ORIGIN = 'http://localhost:5199'
const ORDERS = Array.from({ length: 25 }, (_, i) => ({
  id: `order-${i}`,
  status: 'PAID',
  totalAmount: 1800 + i,
  createdAt: '2026-03-01T10:00:00Z',
}))

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await ctx.addInitScript(() =>
  localStorage.setItem('debug-roles', 'PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER'),
)
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 160)))
page.on('console', (m) => m.type() === 'error' && console.log('[console.error]', m.text().slice(0, 160)))

const seen = []
await page.route('**/api/**', (route) => {
  const url = new URL(route.request().url())
  const path = url.pathname
  seen.push(`${path}${url.search}`)
  const json = (body) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path === '/api/users/me')
    return json({
      firstName: 'Іван',
      lastName: 'Коваленко',
      email: 'ivan@example.com',
      phone: '+380501234567',
      address: { city: 'Київ', addressLine: 'вул. Хрещатик, 22', postalCode: '01001' },
    })
  if (path === '/api/order') {
    const p = Number(url.searchParams.get('page') ?? 0)
    const size = Number(url.searchParams.get('size') ?? 20)
    return json({
      content: ORDERS.slice(p * size, p * size + size),
      page: p,
      size,
      totalElements: ORDERS.length,
      totalPages: Math.ceil(ORDERS.length / size),
    })
  }
  if (path === '/api/products')
    return json({
      content: Array.from({ length: 20 }, (_, i) => ({
        id: `p-${i + 1}`,
        name: `Ночной ирис ${i + 1}`,
        brand: 'Zoria',
        gender: 'UNISEX',
        mainImage: '',
        minPrice: 1800,
        volumes: [30, 50],
        inStock: i % 3 !== 0,
        active: i % 4 !== 0,
      })),
      page: 0,
      size: 20,
      totalElements: 60,
      totalPages: 3,
    })
  if (path === '/api/inventory/stock')
    return json({
      content: Array.from({ length: 20 }, (_, i) => ({
        sku: `IRIS-${i}`,
        productId: 'p-1',
        volumeMl: 30,
        onHand: i,
        reserved: 0,
        updatedAt: '2026-08-02T10:15:00Z',
      })),
      page: 0,
      size: 20,
      totalElements: 80,
      totalPages: 4,
    })
  if (path === '/api/order/manage')
    return json({
      content: Array.from({ length: 20 }, (_, i) => ({
        id: `o-${i}`,
        status: 'PAID',
        totalAmount: 1800 + i,
        createdAt: '2026-03-01T10:00:00Z',
      })),
      page: 0,
      size: 20,
      totalElements: 100,
      totalPages: 5,
    })
  return json({})
})

const state = () =>
  page.evaluate(() => {
    const list = document.querySelector('section:has(h2#account-history) ul')
    return {
      winY: Math.round(scrollY),
      winMax: document.documentElement.scrollHeight - innerHeight,
      listY: list ? Math.round(list.scrollTop) : null,
      listMax: list ? Math.round(list.scrollHeight - list.clientHeight) : null,
      rows: document.querySelectorAll('section:has(h2#account-history) ul li').length,
      requests: window.__seen?.length,
    }
  })

const chrome = () =>
  page.evaluate(() => {
    const h1 = document.querySelector('main h1')
    const cs = getComputedStyle(h1)
    const header = document.querySelector('header')
    const drawer = document.querySelector('#mobile-menu')
    const linksIn = (node) =>
      [...node.querySelectorAll('a')].map((a) => a.textContent.trim()).filter(Boolean)
    return {
      h1: h1.textContent.trim(),
      rule: `${cs.borderBottomWidth} ${cs.borderBottomColor}`,
      h1pb: cs.paddingBottom,
      headerLinks: linksIn(header),
      tabsInPanel: [...document.querySelectorAll('main nav a')].map((a) => a.textContent.trim()),
      tabsVisible: [...document.querySelectorAll('main nav a')].some((a) => a.offsetParent),
      burgerExists: Boolean(document.querySelector('button[aria-controls="mobile-menu"]')),
      burgerLinks: drawer ? linksIn(drawer) : null,
      accountLinksInMain: [...document.querySelectorAll('main a[href="/account"]')].length,
    }
  })

async function openBurger() {
  const button = page.locator('button[aria-controls="mobile-menu"]')
  if (await button.isVisible()) {
    await button.click()
    await page.waitForTimeout(350)
  }
}

console.log('\n=== /account, manager, 1280×900 — can the page scroll with the cursor on the list?')
await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
const box = await page.locator('section:has(h2#account-history) ul').first().boundingBox()
console.log('list box', JSON.stringify({ y: Math.round(box.y), h: Math.round(box.height) }))
console.log('start           ', JSON.stringify(await state()))
await page.mouse.move(640, box.y + 150)
await page.mouse.wheel(0, 500)
await page.waitForTimeout(400)
console.log('wheel ON the list', JSON.stringify(await state()))
await page.mouse.wheel(0, 1500)
await page.waitForTimeout(900)
console.log('wheel to the end ', JSON.stringify(await state()), 'orders requests:', seen.filter((s) => s.startsWith('/api/order')).join(' | '))
await page.screenshot({ path: '.tmp/fix-cabinet-1280.png', fullPage: true })

console.log('\n=== panels at 1280 (burger closed, then open)')
for (const path of ['/account/manage/products', '/account/manage/stock', '/account/manage/orders']) {
  await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  console.log(path, 'closed:', JSON.stringify(await chrome()))
  await openBurger()
  console.log(path, ' open :', JSON.stringify(await chrome()))
  await page.screenshot({ path: `.tmp/fix-${path.split('/').pop()}-1280.png` })
}

console.log('\n=== panels at 768 and 375')
for (const width of [768, 375]) {
  await page.setViewportSize({ width, height: 900 })
  for (const path of ['/account/manage/products', '/account/manage/orders']) {
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    console.log(`${width} ${path} closed:`, JSON.stringify(await chrome()))
    await openBurger()
    console.log(`${width} ${path}  open:`, JSON.stringify(await chrome()))
  }
}

await page.setViewportSize({ width: 375, height: 800 })
await page.goto(ORIGIN + '/account', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.screenshot({ path: '.tmp/fix-cabinet-375.png', fullPage: true })

await browser.close()
