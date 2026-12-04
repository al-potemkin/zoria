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
edit('src/features/admin/products/queries.ts', [
  [`  hideProduct,
  updateProductVariant,
  type CreateProductDto,
  type ProductDto,
  type UpdateVariantDto,`,
   `  hideProduct,
  updateProduct,
  updateProductVariant,
  type CreateProductDto,
  type ProductDto,
  type UpdateProductDto,
  type UpdateVariantDto,`],
])
