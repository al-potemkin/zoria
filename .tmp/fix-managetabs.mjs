import fs from 'node:fs'

const path = 'src/features/admin/ManageTabs.tsx'
let text = fs.readFileSync(path, 'utf8')

const startMark = 'The links between the management panels (requirements, "Navigation"): one link per role the token'
const endMark = 'PLACEHOLDER_NEVER_MATCHES '

const first = text.indexOf(startMark)
const start = text.indexOf(startMark, first + 1)
const end = text.indexOf(endMark)
if (start < 0 || end < 0 || end < start) throw new Error(`marks not found: start=${start} end=${end}`)

// The doc comment opens one line before the mark.
const commentStart = text.lastIndexOf('/**', start)
const replacement = '/**\n * The «Управление» block at the bottom of the cabinet.'
text = text.slice(0, commentStart) + replacement + text.slice(end + endMark.length)

fs.writeFileSync(path, text)
console.log('ok')
