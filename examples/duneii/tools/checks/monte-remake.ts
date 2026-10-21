// Monte Carlo runs of the remake, the counterpart of monte-original.ts: Atreides mission 1 built as the server
// builds it (the computer's players seated), the battle's random generator seeded anew each run, left to play
// itself (no orders) for a while, every unit sampled every few game ticks in the same form as the original's.
// Each run is <out-dir>/remake-<k>.jsonl: a header line { seed }, then { timer, units } lines.
//
//   npx tsx tools/checks/monte-remake.ts <out-dir> [runs 8] [seconds 120] [every-ticks 10] [scenario SCENA001]

import fs from 'fs'
import path from 'path'
import { BattleBuilder } from '../../common/BattleBuilder.ts'
import { DuneGame } from '../../common/DuneGame.ts'
import { ComputerPlayer } from '../../common/ComputerPlayer.ts'
import { Campaign } from '../../common/Campaign.ts'
import type { BattleTables, Scenario } from '../../common/types.ts'

const [out, runs = '8', seconds = '120', every = '10', scenario = 'SCENA001'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-remake.ts <out-dir> [runs] [seconds] [every-ticks] [scenario]')
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
const read = (p: string): unknown => JSON.parse(fs.readFileSync(new URL('../../data/' + p, import.meta.url), 'utf8'))
const loaded: Record<string, unknown> = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) loaded[k] = read(k + '.json')
loaded.build = read('scripts/BUILD_EMC.json')
loaded.team = read('scripts/TEAM_EMC.json')
// The game's own exports, as the server loads them
const tables = loaded as unknown as BattleTables
const builder = new BattleBuilder({ tables, strings: read('strings/DUNE_ENG.json') as string[] })
const mission = Campaign.missionOf(scenario) || 1

for (let k = 0; k < Number(runs); k++) {
  const seed = ((k + 1) * 2654435761) & 0xffffff
  const battle = builder.build(read('scenarios/' + scenario + '.json') as Scenario, mission)
  battle.random.seed(seed)
  const makeComputer = ({ number, house }: { number: number, house: number }) => new ComputerPlayer({ number, house, catalogue: builder.catalogue, seed: seed ^ house })
  const human = battle.houses.all().find((h) => h.brain === 'human')
  if (!human) throw new Error('no human house in ' + scenario)
  const game = new DuneGame({ makeBattle: () => battle, makeComputer, scenario: () => null, start: { house: human.number, mission, scenario } })
  const lines = [JSON.stringify({ seed })]
  const end = Number(seconds) * 50
  let next = 0
  while (battle.clock.timer <= end) {
    if (battle.clock.timer >= next) {
      next += Number(every)
      lines.push(JSON.stringify({ timer: battle.clock.timer, units: battle.units.all().map((u) => ({ index: u.id, type: u.type, house: u.house, x: u.x, y: u.y, hp: u.hp, action: u.action, onMap: !u.inside })) }))
    }
    game.tick([])
  }
  fs.writeFileSync(path.join(out, 'remake-' + k + '.jsonl'), lines.join('\n') + '\n')
  console.log('run ' + k + ' seed ' + seed.toString(16) + ': ' + (lines.length - 1) + ' samples')
}
