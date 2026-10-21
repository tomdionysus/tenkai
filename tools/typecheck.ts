// Type-checks the library, its specs and tools (the root tsconfig.json) and every game with its own tsconfig.json,
// each as its own project, and fails if any has an error.
//
//   npx tsx tools/typecheck.ts [game...]        (games: all; a game's folder name, as in examples/)
import { spawnSync } from 'child_process'
import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const TSC = path.join(ROOT, 'node_modules/.bin/tsc')
const only = process.argv.slice(2)
const projects = only.length ? [] : ['.']
for (const game of fs.readdirSync(path.join(ROOT, 'examples')).sort()) {
  if (only.length && !only.includes(game)) continue
  if (fs.existsSync(path.join(ROOT, 'examples', game, 'tsconfig.json'))) projects.push(path.join('examples', game))
}
let failed = 0
for (const project of projects) {
  const run = spawnSync(TSC, ['-p', project], { cwd: ROOT, encoding: 'utf8' })
  const errors = (run.stdout.match(/error TS\d+/g) || []).length
  console.log((project === '.' ? 'tenkai' : project).padEnd(28), run.status === 0 ? 'ok' : errors + ' errors')
  if (run.status !== 0) {
    failed++
    process.stdout.write(run.stdout.split('\n').slice(0, 20).join('\n') + '\n')
  }
}
process.exit(failed ? 1 : 0)
