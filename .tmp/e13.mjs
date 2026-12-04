import fs from 'node:fs'
const edit = (p, pairs) => {
  let t = fs.readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1
    if (n !== 1) throw new Error(`${p}: match ${n} for ${JSON.stringify(a.slice(0, 45))}`)
    t = t.split(a).join(b)
  }
  fs.writeFileSync(p, t)
  console.log('edited', p)
}

// The row action never used it: the way in is the card.
edit('src/lib/strings.ts', [
  [`        /** \`PUT /api/products/{id}\` — the product's own fields (owner request, 2026-12-04: «Добавь
         *  функционал редактирования товара»). The same word the variant button uses, because from the
         *  manager's side there is one thing being done here: change this perfume. */
        edit: 'Изменить',
`, ''],
])

edit('src/features/admin/products/ProductsPage.test.tsx', [
  [`const hide = vi.fn()`, `const hide = vi.fn()\nconst update = vi.fn()`],
  [`  hide.mockResolvedValue(undefined)
`, `  hide.mockResolvedValue(undefined)
  update.mockResolvedValue(product({ name: 'Ирис ночной' }))
`],
  [`    if (path === '/api/products/p-1' && options?.method === 'DELETE') return hide(path, options)`,
   `    if (path === '/api/products/p-1' && options?.method === 'DELETE') return hide(path, options)
    // Before the generic one-product read below: same path, different verb, and the verb is the point.
    if (path === '/api/products/p-1' && options?.method === 'PUT') return update(path, options)`],
])
