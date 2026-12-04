import fs from 'node:fs'
const edit = (p, pairs) => {
  let t = fs.readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1
    if (n !== 1) throw new Error(`${p}: match ${n} for: ${a.slice(0, 60)}`)
    t = t.split(a).join(b)
  }
  fs.writeFileSync(p, t)
  console.log('edited', p)
}

edit('src/features/admin/stock/StockPage.tsx', [
  [`          // The pager opens with a \`border-t\` of its own: the last row must not add a second one.
          followedByPager={view.totalPages > 1}
`, ''],
  [`  followedByPager,
`, ''],
  [`  /** Whether the pager below draws its own rule, which the last row must not repeat. */
  followedByPager: boolean
`, ''],
  [`      <table className={\`\${tableFixedClass} \${followedByPager ? noLastRowRuleClass : ''}\`}>`,
   `      {/* Never a rule under the final row: the pager below draws one, and with no pager a line under
          the last row reads as a row cut off (owner request, 2026-12-04). */}
      <table className={\`\${tableFixedClass} \${noLastRowRuleClass}\`}>`],
])

edit('src/features/admin/products/ProductsPage.tsx', [
  [`
      {/* The one measure of a panel title in this app: \`mt-6\`, a hairline, \`pb-2\` — the same three
          numbers the warehouse panel uses, so the two pages open with the same rule in the same place
          (owner request, 2026-12-04). «Добавить товар» used to stand on this line, which made the
          header a row of controls 44 px tall and pushed the rule under the button instead of under
          the title. It lives in the toolbar now, at the level of «Строк на странице».

          \`mt-6\` is the gap under the tab bar; with one panel there is no bar (see \`ManageTabs\`) and
          the title is the page's first element, so the gap is not paid for. */}
      <h1 className="mt-6 border-b border-sand pb-2 text-3xl first:mt-0">{copy.title}</h1>
`,
   `      {/* «Добавить товар» is not on this line: a header of controls 44 px tall pushed the rule under
          the button instead of under the title. It lives in the toolbar, at the level of «Строк на
          странице». */}
      <PanelHeader title={copy.title} />
`],
  [`          followedByPager={hasPager}
`, ''],
  [`  followedByPager,
`, ''],
  [`  followedByPager: boolean
`, ''],
  [`      <table className={\`\${productsTableClass} \${followedByPager ? noLastRowRuleClass : ''}\`}>`,
   `      {/* Never a rule under the final row (owner request, 2026-12-04, as in the two other panels). */}
      <table className={\`\${productsTableClass} \${noLastRowRuleClass}\`}>`],
])
