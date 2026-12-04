import fs from 'node:fs'
const p = 'src/components/layout/AppLayout.tsx'
let t = fs.readFileSync(p, 'utf8')
const a = 'className="page-in flex min-h-0 flex-1 flex-col"'
const b = 'className="page-in flex flex-1 flex-col"'
if (t.split(a).length - 1 !== 1) throw new Error('no main class')
t = t.replace(a, b)
// The reason `min-h-0` is deliberately absent: say it once, where it could be "fixed".
const note = `          For every page that does not ask, nothing changes: it arrives as a single flex item with
          \`flex: 0 1 auto\` and stretches across the width exactly as a block did. */}`
const noteNew = `          For every page that does not ask, nothing changes: it arrives as a single flex item with
          \`flex: 0 1 auto\` and stretches across the width exactly as a block did.

          \`flex-1\` gives this box \`flex-basis: 0\`, so its height would be free to collapse into the
          content it holds if it were also allowed to shrink below it. It is not: no \`min-h-0\` here, so
          the flex default \`min-height: auto\` keeps the box at least as tall as its page, and the
          footer stays after the page instead of in the middle of it. */}`
if (t.split(note).length - 1 !== 1) throw new Error('no comment tail')
t = t.replace(note, noteNew)
fs.writeFileSync(p, t)
console.log('AppLayout min-h-0 removed')
