import fs from 'node:fs'
const edit = (p, pairs) => {
  let t = fs.readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1
    if (n !== 1) throw new Error(`${p}: match ${n} for ${JSON.stringify(a.slice(0, 40))}`)
    t = t.split(a).join(b)
  }
  fs.writeFileSync(p, t)
  console.log('edited', p)
}

// schema.ts: `toFormValues` does not belong in the schema module (it would have to import a DTO);
// it moves to `mappers.ts`, where the DTOs already live.
const sc = fs.readFileSync('src/features/admin/products/schema.ts', 'utf8')
const from = sc.indexOf('/**\n * `ProductResponse` \u2192')
const to = sc.indexOf('/**\n * Form \u2192 `UpdateProductRequest`')
if (from < 0 || to < 0 || to <= from) throw new Error('bounds')
fs.writeFileSync('src/features/admin/products/schema.ts', sc.slice(0, from) + sc.slice(to))
console.log('schema.ts: toFormValues moved out')

edit('src/features/admin/products/mappers.ts', [
  [`import type { CatalogItemDto, ProductDto, ProductPageDto } from '@/features/admin/products/api'`,
   `import type { CatalogItemDto, ProductDto, ProductPageDto } from '@/features/admin/products/api'\nimport type { ProductForm } from '@/features/admin/products/schema'`],
])
