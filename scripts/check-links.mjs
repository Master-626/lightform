// Local links only. With a base URL, request every packaged runtime file too.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { works, featured, link, still, poster, clip, demo } from '../catalog.mjs'

const base = process.argv[2]
const read = (file) => readFileSync(file, 'utf8')
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = join(dir, item.name)
    if (item.name.startsWith('.') || item.name === 'node_modules') return []
    return item.isDirectory() ? files(path) : [path]
  })
const slugs = new Set(works.map((w) => w.slug))
const failures = new Set()
const requests = new Set()
let checks = 0
function check(from, target) {
  if (!target || /^(?:https?:|data:|mailto:)/.test(target)) return
  checks++
  const [path, hash] = target.split('#')
  let file = path ? join(dirname(from), decodeURIComponent(path.split('?')[0])) : from
  const fail = () => failures.add(from + ' → ' + target)
  if (target.startsWith('/') || normalize(file).split(sep).includes('..') || !existsSync(file))
    return fail()
  if (statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file) || !statSync(file).size) return fail()
  if (hash && file.endsWith('.html')) {
    if (file === 'index.html' && hash.startsWith('work/')) {
      if (!slugs.has(hash.slice(5))) return fail()
    } else if (!read(file).includes('id="' + hash + '"')) return fail()
  }
  requests.add(file)
}

if (slugs.size !== 35 || works.length !== slugs.size) failures.add('Expected 35 unique work slugs')
for (const slug of featured) check('index.html', '#work/' + slug)
for (const w of works) {
  if (w.portrait && !w.stills.includes(w.portrait)) failures.add(w.slug + ' has no matching portrait still')
  for (const target of [
    link(w),
    demo(w),
    demo(w, true),
    clip(w),
    poster(w),
    ...w.stills.map((s) => still(w, s)),
  ])
    check('index.html', target)
}
for (const file of files('.')) {
  if (file.startsWith('works' + sep)) requests.add(file)
  if (!/\.(html|md|css|m?js)$/.test(file) || file.startsWith('scripts' + sep)) continue
  const content = read(file)
  if (/\.(html|md)$/.test(file)) {
    for (const m of content.matchAll(/\b(?:href|src|poster)="([^"]*)"/g)) check(file, m[1])
    for (const m of content.matchAll(/\]\(([^)\s]+)\)/g)) check(file, m[1])
    for (const m of content.matchAll(/property="og:image" content="([^"]+)"/g)) check(file, m[1])
  } else if (file.endsWith('.css')) {
    for (const m of content.matchAll(/url\(["']?([^"')]+)["']?\)/g)) check(file, m[1])
  } else {
    for (const m of content.matchAll(/(?:from\s*|import\s*(?:\(\s*)?)['"](\.\.?\/[^'"]+)['"]/g))
      check(file, m[1])
  }
}
if (base) {
  const root = new URL(base.endsWith('/') ? base : base + '/')
  const queue = [...requests]
  async function verify() {
    while (queue.length) {
      const file = queue.pop()
      try {
        const r = await fetch(new URL(file, root), { method: 'HEAD', signal: AbortSignal.timeout(5000) })
        if (!r.ok) failures.add(file + ' HTTP ' + r.status)
        if (/\.m?js$/.test(file) && !/javascript/.test(r.headers.get('content-type')))
          failures.add(file + ' MIME')
      } catch (err) {
        failures.add(file + ' ' + err.message)
      }
    }
  }
  await Promise.all([verify(), verify(), verify()])
}
console.log(
  `${checks} local references, ${slugs.size} works, ${base ? requests.size : 0} HTTP checks, ${failures.size} errors`
)
if (failures.size) {
  for (const failure of failures) console.error(failure)
  process.exitCode = 1
}
