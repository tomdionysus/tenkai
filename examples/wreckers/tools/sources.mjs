// Keeps the remake's links to the original's code once the code itself no longer names addresses: for each class in
// remake/src, every line that names a routine (F_1D72) or an address ($18F6A) is written to
// notes/sources/<Class>.md, with the line as it was at a given commit, so a rule can still be traced to the
// listing (listings/, tools/names.txt).
//
//   node tools/sources.mjs <commit>        (run from local/wreckers)
import { execFileSync } from 'child_process'
import fs from 'fs'

const commit = process.argv[2]
if (!commit) {
  console.log('usage: node tools/sources.mjs <commit>')
  process.exit(2)
}
const ADDRESS = /F_[0-9A-F]{4,5}|\$[0-9A-F]{3,5}\b|L_[0-9A-F]{4,5}/g
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 })
const files = git('ls-tree', '--name-only', commit, 'remake/src/').split('\n').filter((f) => f.endsWith('.js'))
fs.mkdirSync('notes/sources', { recursive: true })
let total = 0
for (const file of files) {
  const lines = git('show', commit + ':' + file).split('\n')
  const rows = []
  lines.forEach((text, i) => {
    const found = text.match(ADDRESS)
    if (found) rows.push({ line: i + 1, refs: [...new Set(found)], text: text.trim() })
  })
  if (!rows.length) continue
  total += rows.length
  const name = file.split('/').pop().replace(/\.js$/, '')
  const out = [`# Sources: ${name}`, '',
    `Where \`remake/src/${name}.js\` came from in the original, as its comments said at commit ${commit} (line numbers`,
    'are that commit\'s). The code no longer names addresses; this file, `tools/names.txt` and `listings/` do.', '',
    '| Line | Addresses | As written |', '|---|---|---|',
    ...rows.map((r) => `| ${r.line} | ${r.refs.join(', ')} | ${r.text.replace(/\|/g, '\\|').replace(/`/g, "'")} |`), '']
  fs.writeFileSync(`notes/sources/${name}.md`, out.join('\n'))
}
console.log(`${total} lines from ${files.length} files into notes/sources/`)
