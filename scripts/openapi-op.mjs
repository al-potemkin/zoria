#!/usr/bin/env node
// api:op — read the committed OpenAPI snapshots without opening them in full.
//
//   npm run api:op -- <path-substring> [--spec <name>] [--depth <n>] [--limit <n>]
//
// Prints every operation whose path contains <path-substring>: method, path,
// security, parameters, request body schema and response schemas.
// `$ref`s are resolved one level at a time up to --depth (default 2); deeper
// references are named, not expanded. Extra deps: none.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const SPEC_DIR = join(process.cwd(), 'docs', 'backend', 'openapi')
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']
const DEFAULT_DEPTH = 2
const DEFAULT_LIMIT = 30
const MAX_PROPS = 25
const MAX_ENUM = 12
const MAX_TEXT = 90

const argv = process.argv.slice(2)
const flags = {}
const positional = []
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i].startsWith('--')) {
    flags[argv[i].slice(2)] = argv[i + 1] ?? true
    i += 1
  } else {
    positional.push(argv[i])
  }
}

const query = positional[0]
const maxDepth = Number(flags.depth ?? DEFAULT_DEPTH)
const limit = Number(flags.limit ?? DEFAULT_LIMIT)

function loadSpecs() {
  let files
  try {
    files = readdirSync(SPEC_DIR).filter((f) => f.endsWith('.json'))
  } catch {
    console.error(`Cannot read ${SPEC_DIR}`)
    process.exit(1)
  }
  if (flags.spec) files = files.filter((f) => f.replace(/\.json$/, '').includes(flags.spec))
  return files.map((file) => ({
    name: file.replace(/\.json$/, ''),
    doc: JSON.parse(readFileSync(join(SPEC_DIR, file), 'utf8')),
  }))
}

const specs = loadSpecs()
if (specs.length === 0) {
  console.error(flags.spec ? `No snapshot matches --spec ${flags.spec}` : 'No snapshots found')
  process.exit(1)
}

if (!query) {
  console.log('Usage: npm run api:op -- <path-substring> [--spec <name>] [--depth <n>] [--limit <n>]\n')
  console.log('Paths in the snapshots:')
  for (const { name, doc } of specs) {
    for (const path of Object.keys(doc.paths ?? {})) console.log(`  ${name}  ${path}`)
  }
  process.exit(0)
}

/** Follow one `$ref` (a document-local pointer). Returns null when unresolvable. */
function deref(doc, node) {
  if (!node || typeof node.$ref !== 'string') return node
  const ref = node.$ref
  if (!ref.startsWith('#/')) return { __external: ref }
  const target = ref.slice(2).split('/').reduce((acc, part) => {
    if (!acc) return null
    return acc[part.replace(/~1/g, '/').replace(/~0/g, '~')]
  }, doc)
  if (!target) return { __missing: ref }
  return { __ref: ref, ...target }
}

function shortName(ref) {
  return ref.split('/').pop()
}

function text(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return value
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/** Render a schema to compact one-line-per-property text, expanding $refs up to maxDepth. */
function renderSchema(node, doc, depth, seen, indent, out) {
  const pad = '  '.repeat(indent)
  const resolved = deref(doc, node)
  if (!resolved) {
    out.push(`${pad}(none)`)
    return
  }
  if (resolved.__external) {
    out.push(`${pad}→ external ${resolved.__external}`)
    return
  }
  if (resolved.__missing) {
    out.push(`${pad}⚠ unresolved ${resolved.__missing}`)
    return
  }
  if (resolved.__ref) {
    const name = shortName(resolved.__ref)
    if (depth >= maxDepth) {
      out.push(`${pad}«${name}» (not expanded)`)
      return
    }
    if (seen.has(resolved.__ref)) {
      out.push(`${pad}«${name}» (recursive)`)
      return
    }
    seen = new Set(seen)
    seen.add(resolved.__ref)
    out.push(`${pad}«${name}»`)
    renderSchema({ ...resolved, __ref: undefined }, doc, depth + 1, seen, indent + 1, out)
    return
  }

  for (const key of ['allOf', 'oneOf', 'anyOf']) {
    if (Array.isArray(resolved[key])) {
      out.push(`${pad}${key}:`)
      for (const branch of resolved[key]) renderSchema(branch, doc, depth, seen, indent + 1, out)
      return
    }
  }

  if (resolved.type === 'object' || resolved.properties) {
    const props = Object.entries(resolved.properties ?? {})
    if (props.length === 0) {
      out.push(`${pad}object ${resolved.additionalProperties ? '(open)' : '{}'}`)
      return
    }
    const required = new Set(resolved.required ?? [])
    props.slice(0, MAX_PROPS).forEach(([propName, propSchema]) => {
      const inner = []
      renderSchema(propSchema, doc, depth, seen, indent + 1, inner)
      const flags = []
      if (required.has(propName)) flags.push('required')
      if (propSchema?.nullable) flags.push('nullable')
      const suffix = flags.length ? ` (${flags.join(', ')})` : ''
      const first = inner.shift() ?? ''
      out.push(`${pad}${propName}: ${first.trim()}${suffix}`)
      for (const line of inner) out.push(line)
    })
    if (props.length > MAX_PROPS) out.push(`${pad}… ${props.length - MAX_PROPS} more properties`)
    return
  }

  if (resolved.type === 'array' || resolved.items) {
    const inner = []
    renderSchema(resolved.items ?? {}, doc, depth, seen, indent + 1, inner)
    const first = (inner.shift() ?? '').trim()
    if (inner.length === 0) out.push(`${pad}[ ${first} ]`)
    else {
      out.push(`${pad}[`)
      for (const line of inner) out.push(line)
      out.push(`${pad}]`)
    }
    return
  }

  const bits = [resolved.type ?? 'any']
  if (resolved.format) bits.push(`format=${resolved.format}`)
  if (Array.isArray(resolved.enum)) {
    const shown = resolved.enum.slice(0, MAX_ENUM).map((v) => JSON.stringify(v)).join(', ')
    bits.push(`enum: ${shown}${resolved.enum.length > MAX_ENUM ? ` … (+${resolved.enum.length - MAX_ENUM})` : ''}`)
  }
  if (resolved.default !== undefined) bits.push(`default=${JSON.stringify(resolved.default)}`)
  out.push(`${pad}${bits.join(' ')}${resolved.description ? ` — ${text(resolved.description, 60)}` : ''}`)
}

function renderSecurity(op, doc) {
  const sec = op.security ?? doc.security
  if (!sec) return 'none (public)'
  if (sec.length === 0) return 'none (explicitly public)'
  return sec
    .map((req) => {
      const names = Object.keys(req)
      if (names.length === 0) return 'optional'
      return names.map((n) => `${n}[${(req[n] ?? []).join(',')}]`).join(' + ')
    })
    .join(' or ')
}

function renderParameters(params, doc) {
  if (!params || params.length === 0) return '  (none)'
  return params
    .map((raw) => {
      const p = deref(doc, raw) ?? {}
      const schema = p.schema ?? {}
      const type = [schema.type, schema.format].filter(Boolean).join('/') || 'any'
      const enumSuffix = Array.isArray(schema.enum)
        ? ` enum=${JSON.stringify(schema.enum).slice(0, 70)}`
        : ''
      const def = p.default !== undefined ? ` default=${JSON.stringify(p.default)}` : ''
      return `  ${p.name} (${p.in}${p.required ? ', required' : ', optional'}) ${type}${enumSuffix}${def}`
    })
    .join('\n')
}

function renderContent(content, doc, indent) {
  if (!content) return null
  const out = []
  for (const [mediaType, body] of Object.entries(content)) {
    out.push(`${'  '.repeat(indent)}content-type: ${mediaType}`)
    renderSchema(body.schema ?? {}, doc, 0, new Set(), indent + 1, out)
  }
  return out.join('\n')
}

let printed = 0
let matched = 0

for (const { name, doc } of specs) {
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    if (!path.toLowerCase().includes(query.toLowerCase())) continue
    for (const [method, op] of Object.entries(item)) {
      if (!HTTP_METHODS.includes(method)) continue
      matched += 1
      if (printed >= limit) continue
      printed += 1

      const lines = []
      lines.push(`${method.toUpperCase()} ${path}`)
      lines.push(`  service: ${name}${op.summary ? ` | ${text(op.summary, 60)}` : ''}`)
      lines.push(`  security: ${renderSecurity(op, doc)}`)

      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])]
      lines.push('  parameters:')
      lines.push(renderParameters(params, doc))

      const requestBody = op.requestBody && deref(doc, op.requestBody)
      lines.push('  request body:')
      const req = requestBody ? renderContent(requestBody.content, doc, 2) : null
      lines.push(req ?? '  (none)')

      lines.push('  responses:')
      for (const [code, raw] of Object.entries(op.responses ?? {})) {
        const res = deref(doc, raw) ?? {}
        lines.push(`    ${code} ${text(res.description ?? '', 60)}`)
        const body = renderContent(res.content, doc, 3)
        if (body) lines.push(body)
      }
      console.log(`\n${lines.join('\n')}`)
    }
  }
}

if (matched === 0) {
  console.error(`No operation path contains "${query}". Run without an argument to list all paths.`)
  process.exit(1)
}
if (printed < matched) {
  console.log(`\n… ${matched - printed} more operation(s) not shown. Raise with --limit <n>.`)
}
