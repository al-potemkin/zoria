import { chromium } from '@playwright/test'

const ORIGIN = 'http://localhost:5199'
const summary = (i) => ({
  id: `order-${i}`,
  status: 'PAID',
  totalAmount: 1800 + i,
  createdAt: '2026-03-01T10:00:00Z',
})
const orders = Array.from({ length: 25 }, (_, i) => summary(i + 1))

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await ctx.addInitScript((roles) => {
  localStorage.setItem('debug-roles', roles)
}, process.argv[2] ?? 'PRODUCT_MANAGER,INVENTORY_MANAGER,ORDER_MANAGER')
const page = await ctx.newPage()

const calls = []
page.on('console', (m) => {
  if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 200))
})
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)))

await page.route('**/api/**', async (route) => {
  const url = new URL(route.request().url())
  const path = url.pathname
  calls.push(`${route.request().method()} ${path}${url.search}`)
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
      content: orders.slice(p * size, p * size + size),
      page: p,
      size,
      totalElements: orders.length,
      totalPages: Math.ceil(orders.length / size),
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
        inStock: true,
        active: i % 4 !== 0,
      })),
      page: 0,
      size: 20,
      totalElements: 60,
      totalPages: 3,
    })
  if (/^\/api\/products\/[^/]+$/.test(path))
    return json({
      id: 'p-1',
      name: 'Ночной ирис',
      brand: 'Zoria',
      gender: 'UNISEX',
      scentFamilies: ['FLORAL'],
      mainImage: '',
      active: true,
      updatedAt: '2026-08-02T10:15:00Z',
      variants: [
        { sku: 'IRIS-30', volumeMl: 30, price: 1800, active: true },
        { sku: 'IRIS-50', volumeMl: 50, price: 2600, active: false },
      ],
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

const box = () =>
  page.evaluate(() => {
    const rect = (e) => {
      const b = e.getBoundingClientRect()
      return { h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom) }
    }
    const de = document.documentElement
    const list = document.querySelector('ul')
    const q = (s) => document.querySelector(s)
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      doc: { scrollH: de.scrollHeight, clientH: de.clientHeight, scrollW: de.scrollWidth },
      main: rect(q('main')),
      pageDiv: q('main > div') ? rect(q('main > div')) : null,
      footer: q('footer') ? rect(q('footer')) : null,
      list: list
        ? {
            ...rect(list),
            scrollH: list.scrollHeight,
            clientH: list.clientHeight,
            scrollTop: Math.round(list.scrollTop),
          }
        : null,
      rows: document.querySelectorAll('ul li').length,
    }
  })

async function visit(path, shot) {
  calls.length = 0
  await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  console.log(`\n### ${path}`, JSON.stringify(await box()))
  if (shot) await page.screenshot({ path: `.tmp/${shot}`, fullPage: true })
}

await visit('/account', 'look-cabinet-manager.png')

const before = calls.filter((c) => c.startsWith('GET /api/order')).length
const list = page.locator('ul').first()
await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
await page.waitForTimeout(1500)
console.log('history requests before/after scroll to end:', before, calls.filter((c) => c.startsWith('GET /api/order')).length)
console.log('order calls:', calls.filter((c) => c.includes('/api/order')).join(' | '))
console.log('after scroll:', JSON.stringify(await box()))

// does the window itself scroll?
await page.mouse.move(640, 500)
await page.mouse.wheel(0, 400)
await page.waitForTimeout(300)
console.log('window.scrollY:', await page.evaluate(() => window.scrollY))

await page.setViewportSize({ width: 375, height: 740 })
await page.waitForTimeout(400)
await page.screenshot({ path: '.tmp/look-cabinet-manager-375.png', fullPage: true })
console.log('cabinet @375:', JSON.stringify(await box()))

for (const p of ['/account/manage/products', '/account/manage/stock', '/account/manage/orders']) {
  await page.setViewportSize({ width: 1280, height: 900 })
  await visit(p, `look-${p.split('/').pop()}.png`)
}

await browser.close()
