// Monte Carlo runs of the remake, the counterpart of monte-original.mjs: Atreides mission 1 built as the server
// builds it (the computer's players seated), the battle's random generator seeded anew each run, left to play
// itself (no orders) for a while, every unit sampled every few game ticks in the same form as the original's.
// Each run is <out-dir>/remake-<k>.jsonl: a header line { seed }, then { timer, units } lines.
//
//   node local/duneii/tools/checks/monte-remake.mjs <out-dir> [runs 8] [seconds 120] [every-ticks 10] [scenario SCENA001]

import fs from 'fs'
import path from 'path'
import { BattleBuilder } from '../../remake/src/BattleBuilder.js'
import { DuneGame } from '../../remake/src/DuneGame.js'
import { ComputerPlayer } from '../../remake/src/ComputerPlayer.js'
import { Campaign } from '../../remake/src/Campaign.js'

const [out, runs = '8', seconds = '120', every = '10', scenario = 'SCENA001'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-remake.mjs <out-dir> [runs] [seconds] [every-ticks] [scenario]')
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
const read = (p) => JSON.parse(fs.readFileSync(new URL('../../remake/data/' + p, import.meta.url), 'utf8'))
const tables = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) tables[k] = read(k + '.json')
tables.build = read('scripts/BUILD_EMC.json')
tables.team = read('scripts/TEAM_EMC.json')
const builder = new BattleBuilder({ tables, strings: read('strings/DUNE_ENG.json') })
const mission = Campaign.missionOf(scenario) || 1

for (let k = 0; k < Number(runs); k++) {
  const seed = ((k + 1) * 2654435761) & 0xffffff
  const battle = builder.build(read('scenarios/' + scenario + '.json'), mission)
  battle.random.seed(seed)
  const makeComputer = ({ number, house }) => new ComputerPlayer({ number, house, catalogue: builder.catalogue, seed: seed ^ house })
  const human = battle.houses.all().find((h) => h.brain === 'human')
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
