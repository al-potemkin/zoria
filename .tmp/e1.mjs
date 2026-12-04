import fs from 'node:fs'
const p = 'src/features/admin/orders/OrdersPage.tsx'
let t = fs.readFileSync(p, 'utf8')
const sub = (a, b) => {
  const n = t.split(a).length - 1
  if (n !== 1) throw new Error(`match ${n} for: ${a.slice(0, 60)}`)
  t = t.split(a).join(b)
}
sub("import { ManageTabs } from '@/features/admin/ManageTabs'\n",
    "import { PanelHeader } from '@/features/admin/PanelHeader'\n")
sub(`    <Page wide>
      <ManageTabs />

      {/* \`mt-6\` is the gap under the tab bar; with one panel there is no bar (see \`ManageTabs\`) and
          the title is the page's first element, so the gap is not paid for. */}
      <h1 className="mt-6 border-b border-sand pb-2 text-3xl first:mt-0">{copy.title}</h1>
`,
`    // \`flex grow flex-col\` is what puts the pager above the footer when the table does not fill the
    // screen (owner request, 2026-12-04; measured in \`AppLayout\`).
    <Page wide className="flex grow flex-col">
      {/* The title, and to its right the other two panels and the way to the account (owner request,
          2026-12-04: «на одном уровне с «Товары» с выравниванием по правой стороне»). */}
      <PanelHeader title={copy.title} />
`)
sub(`          // The pager opens with a \`border-t\` of its own: the last row must not add a second one.
          followedByPager={view.totalPages !== null && view.totalPages > 1}
`, '')
sub(`      {view.rows.length > 0 && view.totalPages !== null && view.totalPages > 1 ? (
        <AdminPager
          page={filters.page}
          totalPages={view.totalPages}
          isFetching={table.isFetching}
          onChange={(page) => update({ page })}
        />
      ) : null}
`,
`      {/* \`mt-auto\` puts the pager at the bottom of the screen while the page is not full and does
          nothing when it is: an auto margin has no free space to take. \`pt-8\` is the gap the pager
          used to carry itself. */}
      {view.rows.length > 0 && view.totalPages !== null && view.totalPages > 1 ? (
        <div className="mt-auto pt-8">
          <AdminPager
            page={filters.page}
            totalPages={view.totalPages}
            isFetching={table.isFetching}
            onChange={(page) => update({ page })}
          />
        </div>
      ) : null}
`)
sub(`function OrdersTable({
  rows,
  busyId,
  followedByPager,
  onOpen,
  onAction,
}: {
  rows: OrderRow[]
  busyId: string | null
  followedByPager: boolean
  onOpen: (id: string) => void
  onAction: (action: ManagerOrderAction, id: string) => void
}) {`,
`function OrdersTable({
  rows,
  busyId,
  onOpen,
  onAction,
}: {
  rows: OrderRow[]
  busyId: string | null
  onOpen: (id: string) => void
  onAction: (action: ManagerOrderAction, id: string) => void
}) {`)
sub("      <table className={`${ordersTableClass} ${followedByPager ? noLastRowRuleClass : ''}`}>",
`      {/* The last order never closes with a rule: under it is either the pager, which draws its own,
          or the end of the page — and in both cases a line under the final row reads as a row that was
          cut off (owner request, 2026-12-04: «убери разделитель после последней позиции»). */}
      <table className={\`\${ordersTableClass} \${noLastRowRuleClass}\`}>`)
fs.writeFileSync(p, t)
console.log('OrdersPage edited')
