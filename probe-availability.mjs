import { chromium } from 'playwright'

const product = (i) => ({
  id: `p${i}`,
  name: `Écharde ${i}`,
  brand: 'Maison Zoria',
  gender: 'UNISEX',
  scents: ['FLORAL'],
  description: 'Амбра, ирис, ветивер.',
  mainImage: 'https://cdn.example/1.jpg',
  gallery: [],
  minPrice: 4900,
  volumes: [30, 50],
  inStock: true,
  active: true,
})
const body = { content: Array.from({ length: 8 }, (_, i) => product(i + 1)), page: 0, size: 12, totalPages: 1, totalElements: 23 }

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
await page.route('**/api/products*', (r) =>
  r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }),
)
await page.route('https://cdn.example/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: '' }))
await page.goto('http://localhost:4173/catalogue')
await page.getByRole('link', { name: /Écharde 1/ }).first().waitFor()

const geometry = await page.evaluate(() => {
  const fieldsets = [...document.querySelectorAll('main fieldset')]
  const named = (text) =>
    fieldsets.find((f) => f.querySelector('legend span')?.textContent?.trim() === text)
  const gap = (legendText) => {
    const fieldset = named(legendText)
    if (!fieldset) return { error: `no fieldset ${legendText}` }
    const legend = fieldset.querySelector('legend')
    const first = fieldset.querySelectorAll('legend ~ *')[0]
    const control = first.matches('label') ? first : first.querySelector('label') ?? first
    const lg = legend.getBoundingClientRect()
    const ct = control.getBoundingClientRect()
    return {
      legendBottom: Math.round(lg.bottom),
      controlTop: Math.round(ct.top),
      gap: Math.round(ct.top - lg.bottom),
      rowHeight: Math.round(ct.height),
    }
  }

  const input = document.querySelector('main input[type="checkbox"]')
  const box = input.getBoundingClientRect()
  const styles = getComputedStyle(input)
  const icon = input.nextElementSibling
  const iconStyles = getComputedStyle(icon)
  const label = input.closest('label')
  const labelText = getComputedStyle(label.querySelector('span'))
  const legend = named('В наличии').querySelector('span')
  const legendText = getComputedStyle(legend)
  const count = [...label.querySelectorAll('span')].at(-1)

  return {
    availability: gap('В наличии'),
    gender: gap('Пол'),
    scent: gap('Верхние ноты'),
    box: {
      width: Math.round(box.width),
      height: Math.round(box.height),
      appearance: styles.appearance,
      borderRadius: styles.borderRadius,
      background: styles.backgroundColor,
      border: `${styles.borderWidth} ${styles.borderStyle} ${styles.borderColor}`,
    },
    unchecked: { iconOpacity: getComputedStyle(icon).opacity },
    text: {
      family: labelText.fontFamily.split(',')[0],
      size: labelText.fontSize,
      color: labelText.color,
    },
    legend: { family: legendText.fontFamily.split(',')[0], size: legendText.fontSize, color: legendText.color },
    count: { text: count.textContent, color: getComputedStyle(count).color },
  }
})

await page.getByRole('checkbox', { name: /В наличии/ }).check()
const checked = await page.evaluate(() => {
  const input = document.querySelector('main input[type="checkbox"]')
  const icon = input.nextElementSibling
  const s = getComputedStyle(input)
  return {
    background: s.backgroundColor,
    border: `${s.borderWidth} ${s.borderStyle} ${s.borderColor}`,
    iconOpacity: getComputedStyle(icon).opacity,
    iconColor: getComputedStyle(icon).color,
    iconSize: getComputedStyle(icon).width,
    iconInk: !!icon.querySelector('svg'),
    // Does the drawn box actually sit under the pointer area of the label?
    hitsLabel: (() => {
      const r = input.getBoundingClientRect()
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return el === input ? 'input' : `${el.tagName}.${el.className}`
    })(),
  }
})

console.log(JSON.stringify({ geometry, checked }, null, 2))
await browser.close()
