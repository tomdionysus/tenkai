// Keeps the remake's links to the original's code (the code itself names no addresses): for each class in
// src, every line that names a routine (F_1D72) or an address ($18F6A) is written to
// notes/sources/<Class>.md, with the line as it was at a given commit, so a rule can still be traced to the
// listing (listings/, tools/names.txt).
//
//   npx tsx tools/sources.ts <commit>        (run from examples/wreckers)
import { execFileSync } from 'child_process'
import fs from 'fs'

const commit = process.argv[2]
if (!commit) {
  console.log('usage: npx tsx tools/sources.ts <commit>')
  process.exit(2)
}
const ADDRESS = /F_[0-9A-F]{4,5}|\$[0-9A-F]{3,5}\b|L_[0-9A-F]{4,5}/g
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 })
const files = git('ls-tree', '--name-only', commit, 'src/').split('\n').filter((f) => /\.[jt]s$/.test(f))
fs.mkdirSync('notes/sources', { recursive: true })
let total = 0
for (const file of files) {
  const lines = git('show', commit + ':' + file).split('\n')
  const rows: { line: number, refs: string[], text: string }[] = []
  lines.forEach((text, i) => {
    const found = text.match(ADDRESS)
    if (found) rows.push({ line: i + 1, refs: [...new Set(found)], text: text.trim() })
  })
  if (!rows.length) continue
  total += rows.length
  const name = (file.split('/').pop() as string).replace(/\.[jt]s$/, '')
  const out = [`# Sources: ${name}`, '',
    `Where \`${file}\` comes from in the original: the routines and addresses behind each of its rules (the`,
    'code names none; this file, `tools/names.txt` and `listings/` do).', '',
    '| Line | Addresses | As written |', '|---|---|---|',
    ...rows.map((r) => `| ${r.line} | ${r.refs.join(', ')} | ${r.text.replace(/\|/g, '\\|').replace(/`/g, "'")} |`), '']
  fs.writeFileSync(`notes/sources/${name}.md`, out.join('\n'))
}
console.log(`${total} lines from ${files.length} files into notes/sources/`)
