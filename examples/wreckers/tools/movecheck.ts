// Compare the remake's movement with the original's, tick by tick (tools/checks/move.ts; check.html runs
// the same check in a browser): run tools/movetrace.py for a seed (or read TRACE=<file>), run the same commands
// through the remake's Mover, and report the first tick where they differ.
//   npx tsx tools/movecheck.ts <seed> <ticks>
import fs from 'fs'
import type { TableLoader } from '../common/types.ts'
import { execFileSync } from 'child_process'
import { moveCheck } from './checks/move.ts'
import type { MoveTrace } from './checks/move.ts'

const root = new URL('..', import.meta.url).pathname
// The game's own data files, as the tools wrote them
const data: TableLoader = (n) => JSON.parse(fs.readFileSync(root + 'data/' + n + '.json', 'utf8'))
const [seed, ticks] = process.argv.slice(2).map(Number)
const trace: MoveTrace = process.env.TRACE ? JSON.parse(fs.readFileSync(process.env.TRACE, 'utf8')) : JSON.parse(execFileSync(root + '../../tools/amiga/.venv/bin/python', ['-I', root + 'tools/movetrace.py', String(seed), String(ticks)], { cwd: root, maxBuffer: 1 << 26, encoding: 'utf8' }))
const check = moveCheck(trace, data)
while (check.step());
console.log('seed %d, %s', seed, check.report()[0])
