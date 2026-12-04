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

const PAGER_OLD = `        <AdminPager
          page={filters.page}
          totalPages={view.totalPages}
          isFetching={table.isFetching}
          onChange={(page) => update({ page })}
        />`
const PAGER_NEW = `        <div className="mt-auto pt-8">
          <AdminPager
            page={filters.page}
            totalPages={view.totalPages}
            isFetching={table.isFetching}
            onChange={(page) => update({ page })}
          />
        </div>`

edit('src/features/admin/stock/StockPage.tsx', [
  [`import { ManageTabs } from '@/features/admin/ManageTabs'\n`,
   `import { PanelHeader } from '@/features/admin/PanelHeader'\n`],
  [`    <Page wide>
      <ManageTabs />

      {/* \`mt-6\` is the gap under the tab bar; with one panel there is no bar (see \`ManageTabs\`)
          and the title is the page's first element, so the gap is not paid for. */}
      <h1 className="mt-6 border-b border-sand pb-2 text-3xl first:mt-0">{strings.admin.stock.title}</h1>
`,
   `    // See \`AppLayout\` and the orders panel: a page that grows is what lets the pager of a short
    // table sit above the footer instead of under the last row.
    <Page wide className="flex grow flex-col">
      <PanelHeader title={strings.admin.stock.title} />
`],
  [PAGER_OLD, PAGER_NEW],
  [`  followedByPager,
  onAction,
}: {
  rows: StockRow[]
  busySku: string | null
  /** Whether the pager below draws its own rule, which the last row must not repeat. */
  followedByPager: boolean
`,
   `  onAction,
}: {
  rows: StockRow[]
  busySku: string | null
`],
  [`      <table className={\`\${tableFixedClass} \${followedByPager ? noLastRowRuleClass : ''}\`}>`,
   `      {/* Never a rule under the final row: the pager below draws one, and where there is no pager a
          line under the last row reads as a row cut off (owner request, 2026-12-04). */}
      <table className={\`\${tableFixedClass} \${noLastRowRuleClass}\`}>`],
])

edit('src/features/admin/products/ProductsPage.tsx', [
  [`import { ManageTabs } from '@/features/admin/ManageTabs'\n`,
   `import { PanelHeader } from '@/features/admin/PanelHeader'\n`],
  [`    <Page wide>
      <ManageTabs />
`,
   `    // See \`AppLayout\` and the orders panel: a page that grows is what lets the pager of a short
    // table sit above the footer instead of under the last row.
    <Page wide className="flex grow flex-col">
`],
  [PAGER_OLD, PAGER_NEW],
])
