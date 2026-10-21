// The remake's building against the original's (a log from the emulator: the construction yard's record and the
// credits each sample, as build/shots/flow/log.json): Atreides mission 1, the windtrap chosen and started, then
// the battle run on; for every countDown the original logged, the remake's credits and remainder at that countDown
// must be the same, and the steps 7 game ticks apart.
//
//   npx tsx tools/checks/build-check.ts [log.json]

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { BattleBuilder } from '../../common/BattleBuilder.ts'
import type { BattleOrder, BattleTables, DuneEvent, Scenario } from '../../common/types.ts'

/** A sample of the emulator's log: the construction yard's record and the credits. */
interface LogSample {
  yard?: { state: number, objectType: number, countDown: number, remainder: number }
  credits: number[]
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p: string): unknown => JSON.parse(fs.readFileSync(path.join(root, 'data', p), 'utf8'))
const loaded: Record<string, unknown> = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) loaded[k] = read(k + '.json')
loaded.build = read('scripts/BUILD_EMC.json')
loaded.team = read('scripts/TEAM_EMC.json')
// The game's own exports, as the server loads them
const tables = loaded as unknown as BattleTables
const battle = new BattleBuilder({ tables, strings: read('strings/DUNE_ENG.json') as string[], rate: 20 }).build(read('scenarios/SCENA001.json') as Scenario, 1)
const house = battle.houses.get(1)
if (!house) throw new Error('no Atreides')
house.player = 1
const yard = battle.structures.all().find((s) => s.type === 8 && s.house === 1)
if (!yard) throw new Error('no construction yard')
// The emulator's log, as written by the flow script
const original = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, 'build/shots/flow/log.json'), 'utf8')) as LogSample[]

const events: DuneEvent[] = []
const run = (orders: BattleOrder[] = []) => events.push(...battle.tick([{ player: 1, actions: orders }]))
for (let i = 0; i < 20; i++) run()
console.log('yard objectType', yard.objectType, 'state', yard.state, 'options', yard.options)
run([{ order: 'choose', structure: yard.id, item: 9 }])
run([{ order: 'build', structure: yard.id }])
const seen = new Map<number, { credits: number, remainder: number, timer: number }>()
let last: number | null = null
const gaps = new Set<number>()
for (let i = 0; i < 2000 && yard.state !== 2; i++) {
  run()
  if (yard.countDown !== last) {
    const before = last !== null ? seen.get(last) : undefined
    if (before) gaps.add(battle.clock.timer - before.timer)
    seen.set(yard.countDown, { credits: house.credits, remainder: yard.buildCostRemainder, timer: battle.clock.timer })
    last = yard.countDown
  }
}
seen.set(0, { credits: house.credits, remainder: 0, timer: battle.clock.timer })
let bad = 0
let compared = 0
for (const o of original) {
  if (!o.yard || o.yard.state === 0 || o.yard.objectType !== 9) continue
  const r = seen.get(o.yard.countDown)
  compared++
  if (!r || r.credits !== o.credits[1] || r.remainder !== o.yard.remainder) {
    bad++
    console.log('differs at countDown', o.yard.countDown, 'original', o.credits[1], o.yard.remainder, 'remake', r && r.credits, r && r.remainder)
  }
}
console.log('compared', compared, 'differing', bad, 'step gaps (game ticks)', [...gaps].join(','), 'final', yard.state, house.credits)
console.log('messages', events.filter((e) => e.name === 'message' || e.name === 'hint').map((e) => JSON.stringify(e.data)).join(' | '))
