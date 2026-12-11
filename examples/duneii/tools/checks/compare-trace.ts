// The remake's battle against a trace of the original (original-trace.ts): the same scenario run, units matched by
// creation order, compared on the game timer (the original's 50 a second against the remake's ticks); prints, for
// each sample, the units that differ in position (tiles) or facing.
//
//   npx tsx tools/checks/compare-trace.ts <trace.jsonl> [ticks-a-second 20]
import fs from 'fs'
import { BattleBuilder } from '../../common/BattleBuilder.ts'
import { DuneGame } from '../../common/DuneGame.ts'
import { ComputerPlayer } from '../../common/ComputerPlayer.ts'
import type { BattleTables, Scenario } from '../../common/types.ts'
import type { OriginalUnit } from './DuneRecords.ts'

/** A sample of original-trace.ts's trace. */
interface TraceSample {
  frame: number
  timer: number
  units: OriginalUnit[]
}

const R = new URL('../../', import.meta.url).pathname
const read = (p: string): unknown => JSON.parse(fs.readFileSync(R + 'data/' + p, 'utf8'))
const loaded: Record<string, unknown> = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap']) loaded[k] = read(k + '.json')
// The game's own exports, as the server loads them
const tables = loaded as unknown as BattleTables
const battle = new BattleBuilder({ tables }).build(read('scenarios/SCENA001.json') as Scenario, 1)
const makeComputer = ({ number, house }: { number: number, house: number }) => new ComputerPlayer({ number, house, catalogue: battle.orders.catalogue, seed: house + 1 })
// Made for what it does to the battle: it gives the computer's houses their players
new DuneGame({ makeBattle: () => battle, makeComputer, scenario: () => null, start: { house: battle.houses.all().find((h) => h.brain === 'human')!.number, mission: 1, scenario: 'test' } })
const rate = Number(process.argv[3] || 20)
// original-trace.ts's lines
const trace = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((line) => JSON.parse(line) as TraceSample)
const first = trace[0].units[0].index
let ticks = 0
for (const s of trace) {
  const want = Math.round(s.timer / 50 * rate)
  while (ticks < want) { battle.tick(); ticks++ }
  const rows: string[] = []
  for (const o of s.units) {
    const u = battle.units.get(o.index - first + 1)
    if (!u) { rows.push(o.index + ':gone'); continue }
    const d = Math.max(Math.abs(u.x - o.x), Math.abs(u.y - o.y))
    if (d || u.facing !== o.facing) rows.push(o.index + ':d' + (d / 256).toFixed(1) + (u.facing !== o.facing ? ' f' + u.facing + '/' + o.facing : ''))
  }
  console.log('timer', s.timer, 'tick', ticks, rows.join('  '))
}
