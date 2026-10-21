// Monte Carlo runs of the original: Atreides mission 1 booted in the kit's a500 (original-commands.sh), then, run
// after run, the random generator's seed ($45508, bytes 1-3) poked to a new value at the battle's start and the
// battle left to play itself (no orders) for a while, every unit sampled every few frames. The seeds make the runs
// differ as the original's randomness would; monte-compare.mjs sets them against the remake's (monte-remake.mjs).
// Each run is <out-dir>/original-<k>.jsonl: a header line { seed }, then { timer, units } lines.
//
//   node examples/duneii/tools/checks/monte-original.mjs <out-dir> [runs 8] [seconds 120] [every-frames 10] [first 0]

import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.mjs'
import { DuneRecords } from './DuneRecords.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const [out, runs = '8', seconds = '120', every = '10', first = '0'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-original.mjs <out-dir> [runs] [seconds] [every-frames] [first]')
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
const SEED = 0x45508
const commands = execFileSync('sh', [path.join(here, 'original-commands.sh')], { encoding: 'utf8' })

for (let k = Number(first); k < Number(first) + Number(runs); k++) {
  const started = Date.now()
  const a500 = new A500({
    binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
    rom: path.join(process.env.HOME, 'Amiga/Kickstart 1.3.rom'),
    disks: [path.join(root, 'original/DUNE2-1.ADF'), path.join(root, 'original/DUNE2-2.ADF')]
  })
  await a500.start()
  try {
    await a500.script(commands)
    const records = new DuneRecords({ a500, hunks: path.join(root, 'build/exe/hunks.bin') })
    await records.locate()
    // A seed of the run's own: bytes 1-3 of the long (byte 0 is kept but never used)
    const seed = ((k + 1) * 2654435761) & 0xffffff
    const at = records.address(SEED)
    const was = await a500.long(at)
    await a500.poke(at, Buffer.from([(was >>> 24) & 0xff, (seed >> 16) & 0xff, (seed >> 8) & 0xff, seed & 0xff]))
    const lines = [JSON.stringify({ seed, was })]
    const frames = Math.round(Number(seconds) * 50)
    for (let f = 0; f <= frames; f += Number(every)) {
      lines.push(JSON.stringify({ timer: await records.timer(), units: (await records.units()).map((u) => ({ index: u.index, type: u.type, house: u.house, x: u.x, y: u.y, hp: u.hp, action: u.action, onMap: u.onMap })) }))
      await a500.send('run ' + every)
    }
    fs.writeFileSync(path.join(out, 'original-' + k + '.jsonl'), lines.join('\n') + '\n')
    console.log('run ' + k + ' seed ' + seed.toString(16) + ': ' + (lines.length - 1) + ' samples in ' + Math.round((Date.now() - started) / 1000) + ' s')
  } finally {
    await a500.stop()
  }
}
