import fs from 'node:fs'
const edit = (p, pairs) => {
  let t = fs.readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1
    if (n !== 1) throw new Error(`${p}: match ${n} for: ${JSON.stringify(a.slice(0, 60))}`)
    t = t.split(a).join(b)
  }
  fs.writeFileSync(p, t)
  console.log('edited', p)
}
edit('src/features/admin/stock/StockPage.tsx', [
  [`          followedByPager={view.totalPages > 1}
`, ''],
])
edit('src/features/admin/products/ProductsPage.tsx', [
  [`          followedByPager={hasPager}
`, ''],
  [`  followedByPager,
`, ''],
  [`  followedByPager: boolean
`, ''],
  [`      {/* \`noLastRowRuleClass\`, and only when the pager follows: the pager opens with a \`border-t\` of
          its own, and two rules four pixels apart read as a mistake. */}
      <table className={\`\${productsTableClass} \${followedByPager ? noLastRowRuleClass : ''}\`}>`,
   `      {/* Never a rule under the final row: the pager below draws one, and with no pager a line under
          the last row reads as a row cut off (owner request, 2026-12-04, as in the two other panels). */}
      <table className={\`\${productsTableClass} \${noLastRowRuleClass}\`}>`],
])
