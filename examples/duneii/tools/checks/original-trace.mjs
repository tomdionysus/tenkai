// A trace of the original's battle from the emulator: boots to Atreides mission 1 (original-commands.sh), finds the
// program in memory, then every few frames records the game timer and every unit (type, house, position, hit
// points, action, facing), as JSON lines, for the Monte Carlo comparison with the remake (as Wreckers' station
// traces were).
//
//   node examples/duneii/tools/checks/original-trace.mjs <out.jsonl> [seconds 120] [every-frames 10]

import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.mjs'
import { DuneRecords } from './DuneRecords.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const [out, seconds = '120', every = '10'] = process.argv.slice(2)
if (!out) {
  console.log('usage: original-trace.mjs <out.jsonl> [seconds] [every-frames]')
  process.exit(2)
}

const a500 = new A500({
  binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
  rom: path.join(process.env.HOME, 'Amiga/Kickstart 1.3.rom'),
  disks: [path.join(root, 'original/DUNE2-1.ADF'), path.join(root, 'original/DUNE2-2.ADF')]
})
await a500.start()
await a500.script(execFileSync('sh', [path.join(here, 'original-commands.sh')], { encoding: 'utf8' }))
const records = new DuneRecords({ a500, hunks: path.join(root, 'build/exe/hunks.bin') })
const offset = await records.locate()
console.log('program data at listing + $' + offset.toString(16))
const lines = []
const frames = Math.round(Number(seconds) * 50)
for (let f = 0; f <= frames; f += Number(every)) {
  lines.push(JSON.stringify({ frame: f, timer: await records.timer(), units: await records.units() }))
  await a500.send('run ' + every)
}
fs.writeFileSync(out, lines.join('\n') + '\n')
console.log('saved ' + out + ': ' + lines.length + ' samples')
await a500.stop()
