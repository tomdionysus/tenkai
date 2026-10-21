// The snapshot check: a station run for a while, its snapshot sent through JSON into a fresh station, then both
// run on with the same commands; their snapshots must stay the same at every tick. A part of the state that a
// snapshot leaves out shows as the two stations going apart.
//
//   npx tsx tools/checks/roundtrip.ts [ticks before] [ticks after] [seed] [droids]      (run from examples/wreckers)
//
// With `droids`, every droid is ordered to the officer's room (Cryogenics) at the start, so they come near him.
import fs from 'fs'
import { Station } from '../../common/Station.ts'
import type { StationCommand, StationData } from '../../common/types.ts'

const before = Number(process.argv[2] || 3000)
const after = Number(process.argv[3] || 1500)
let seed = Number(process.argv[4] || 7)
const droidsCome = process.argv[5] === 'droids'
const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
// The game's own data files, as the tools wrote them
const tables: Record<string, unknown> = {}
for (const k of ['world', 'officer', 'shots', 'lifts', 'aliens', 'messages', 'officers', 'droids', 'outside', 'battlepod', 'screens', 'terminals']) {
  tables[k] = JSON.parse(fs.readFileSync(new URL('../../data/' + k + '.json', import.meta.url), 'utf8'))
}
const data = tables as unknown as StationData
const build = () => {
  const st = new Station(data, {})
  st.me.setPods()
  return st
}
// A walk of held directions and fire, changing every so often
const commands: StationCommand[] = []
let held = { up: false, down: false, left: false, right: false, fire: false }
for (let i = 0; i < before + after; i++) {
  if (random() < 0.05) held = { up: random() < 0.3, down: random() < 0.3, left: random() < 0.3, right: random() < 0.3, fire: random() < 0.4 }
  commands.push(Object.assign({ player: 1 }, held))
}
const a = build()
// Officer 0 wakes for player 1, as the commander screen's first choice does
a.act({ wake: 0 })
if (droidsCome) for (const x of a.droids.list) if (x.model !== null) a.droids.order(x.id, 6)
for (let i = 0; i < before; i++) a.tick([commands[i]])
const b = build()
b.restore(JSON.parse(JSON.stringify(a.snapshot())))
const firstDifference = (x: unknown, y: unknown, path = ''): string | null => {
  if (JSON.stringify(x) === JSON.stringify(y)) return null
  if (x && y && typeof x === 'object' && typeof y === 'object') {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const d: string | null = firstDifference((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], path + '.' + k)
      if (d) return d
    }
  }
  return path + ': ' + JSON.stringify(x).slice(0, 160) + ' / ' + JSON.stringify(y).slice(0, 160)
}
let d = firstDifference(a.snapshot(), b.snapshot())
if (d) {
  console.log('differs straight after restoring at ' + d)
  process.exit(1)
}
for (let i = before; i < before + after; i++) {
  a.tick([commands[i]])
  b.tick([commands[i]])
  d = firstDifference(a.snapshot(), b.snapshot())
  if (d) {
    console.log('differs after ' + (i - before + 1) + ' ticks at ' + d)
    process.exit(1)
  }
}
const s = a.snapshot()
console.log(`identical for ${after} ticks after restoring at tick ${before}: ${s.aliens.entities.filter((e) => e && e.state !== 0xff).length} aliens, ${s.droids.list.filter((x) => x.record).length} droid records, officer at ${[s.crew[0].body.x, s.crew[0].body.y, s.crew[0].body.z]}`)
