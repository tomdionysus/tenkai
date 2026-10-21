// Compare the remake's movement with the original's, tick by tick (tools/checks/move.js; remake/check.html runs
// the same check in a browser): run tools/movetrace.py for a seed (or read TRACE=<file>), run the same commands
// through the remake's Mover, and report the first tick where they differ.
//   node tools/movecheck.mjs <seed> <ticks>
import fs from 'fs'
import { execFileSync } from 'child_process'
import { moveCheck } from './checks/move.js'

const root = new URL('..', import.meta.url).pathname
const data = (n) => JSON.parse(fs.readFileSync(root + 'remake/data/' + n + '.json'))
const [seed, ticks] = process.argv.slice(2).map(Number)
const trace = process.env.TRACE ? JSON.parse(fs.readFileSync(process.env.TRACE)) : JSON.parse(execFileSync(root + '../amiga-tools/.venv/bin/python', ['-I', root + 'tools/movetrace.py', String(seed), String(ticks)], { cwd: root, maxBuffer: 1 << 26 }))
const check = moveCheck(trace, data)
while (check.step());
console.log('seed %d, %s', seed, check.report()[0])
