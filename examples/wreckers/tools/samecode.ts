// Shows that edits to src changed comments only: each changed file, minified (which drops comments and
// whitespace), must equal the same file at a commit, minified.
//
//   npx tsx tools/samecode.ts [commit]        (default HEAD; run from examples/wreckers)
import { execFileSync } from 'child_process'
import fs from 'fs'
import { transformSync } from 'esbuild'

const commit = process.argv[2] || 'HEAD'
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 })
const changed = git('diff', '--name-only', commit, '--', 'src').split('\n').filter((f) => /\.[jt]s$/.test(f))
const min = (code: string) => transformSync(code, { minify: true, loader: 'ts', format: 'esm' }).code
let bad = 0
for (const f of changed) {
  let before = ''
  try {
    before = git('show', commit + ':' + f)
  } catch (e) {
    console.log('new file: ' + f)
    continue
  }
  const after = fs.readFileSync(f, 'utf8')
  if (min(before) !== min(after)) {
    bad++
    console.log('code changed: ' + f)
  }
}
console.log(`${changed.length} files changed, ${bad} with code changes`)
process.exit(bad ? 1 : 0)
