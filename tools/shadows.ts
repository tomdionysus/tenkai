// Fields a game's classes assign (this.name = ...) that shadow a method or accessor of the Tenkai class they
// extend: a scene's `background(context)` replaced by a picture, say, which the base's draw then calls. Run from
// the repository root over the folders to check:
//
//   npx tsx tools/shadows.ts examples/duneii/src [more folders]
//
// Prints one line a class with a shadowing field; nothing when there is none.
import fs from 'fs'
import path from 'path'
import * as Tenkai from '../index.ts'

type Kind = 'accessor' | 'method' | 'value'
// A class from Tenkai's exports, by its name
const tenkai = (name: string): Function | null => {
  const value = (Tenkai as Record<string, unknown>)[name]
  return typeof value === 'function' ? value : null
}

const members = (cls: Function) => {
  const out = new Map<string, Kind>()
  for (let p = cls.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(p))) {
      if (k !== 'constructor' && !out.has(k)) out.set(k, d.get || d.set ? 'accessor' : typeof d.value === 'function' ? 'method' : 'value')
    }
  }
  return out
}

const files: string[] = []
for (const d of process.argv.slice(2)) {
  for (const f of fs.readdirSync(d, { recursive: true, encoding: 'utf8' })) if (/\.m?[jt]s$/.test(f) && !/node_modules|\bdist\b/.test(f)) files.push(path.join(d, f))
}
// Each class with its base and the fields its own body assigns (the body: from its head to the next class or the end)
const classes = new Map<string, { file: string, base: string | null, fields: Set<string> }>()
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const heads = [...s.matchAll(/class\s+(\w+)(?:\s+extends\s+([\w.]+))?\s*\{/g)]
  heads.forEach((m, i) => {
    const body = s.slice(m.index, i + 1 < heads.length ? heads[i + 1].index : s.length)
    const fields = new Set<string>()
    for (const a of body.matchAll(/\bthis\.(\w+)\s*=[^=]/g)) fields.add(a[1])
    classes.set(m[1], { file: f, base: m[2] || null, fields })
  })
}
const resolve = (name: string | null, seen = new Set<string>()): Function | null => {
  if (!name) return null
  const own = tenkai(name)
  if (own) return own
  const c = classes.get(name)
  if (!c || seen.has(name)) return null
  seen.add(name)
  return resolve(c.base, seen)
}
let found = 0
for (const [name, c] of classes) {
  const base = resolve(c.base)
  if (!base) continue
  const mem = members(base)
  const hits = [...c.fields].filter((f) => mem.has(f) && mem.get(f) !== 'value')
  if (hits.length) {
    found++
    console.log(`${c.file}: ${name} extends ${c.base} (${base.name}): ${hits.map((f) => f + ' (' + mem.get(f) + ')').join(', ')}`)
  }
}
process.exit(found ? 1 : 0)
