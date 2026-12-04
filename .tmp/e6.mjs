import fs from 'node:fs'
const p = 'src/features/admin/products/ProductsPage.tsx'
let t = fs.readFileSync(p, 'utf8')
const sub = (a, b) => {
  const n = t.split(a).length - 1
  if (n !== 1) throw new Error(`match ${n} for: ${JSON.stringify(a.slice(0, 50))}`)
  t = t.split(a).join(b)
}
sub(`          // The pager opens with a \`border-t\` of its own: the last row must not add a second one.
          followedByPager={hasPager}
`, '')
sub(`  errorId,
  actionErrorMessage,
  followedByPager,
  onOpenCard,`, `  errorId,
  actionErrorMessage,
  onOpenCard,`)
sub(`  errorId: string | null
  actionErrorMessage: string | null
  followedByPager: boolean
  onOpenCard: (productId: string) => void`, `  errorId: string | null
  actionErrorMessage: string | null
  onOpenCard: (productId: string) => void`)
sub(`      {/* \`noLastRowRuleClass\`, and only when the pager follows: the pager opens with a \`border-t\` of
          its own, and the row's \`border-b\` four pixels under it reads as a mistake, not as a rhythm. */}
      <table className={\`\${productsTableClass} \${followedByPager ? noLastRowRuleClass : ''}\`}>`,
`      {/* Never a rule under the final row: where the pager follows it draws its own \`border-t\`, and
          where it does not, a line under the last row reads as a row cut off (owner request,
          2026-12-04, as in the two other panels). */}
      <table className={\`\${productsTableClass} \${noLastRowRuleClass}\`}>`)
fs.writeFileSync(p, t)
console.log('products table cleaned')
