// A battle run headless: a scenario built, a player joined, orders given, minutes of ticks run, and what happened
// printed (units, structures, credits, outcome). Catches crashes and stuck logic before a browser is involved.
//
//   node local/duneii/tools/checks/battle.mjs [scenario] [seconds]      (default SCENA001, 120)
import fs from 'fs'
import { BattleBuilder } from '../../remake/src/BattleBuilder.js'
import { DuneGame } from '../../remake/src/DuneGame.js'
import { ComputerPlayer } from '../../remake/src/ComputerPlayer.js'

const name = (process.argv[2] || 'SCENA001').toUpperCase()
const seconds = Number(process.argv[3] || 120)
const read = (p) => JSON.parse(fs.readFileSync(new URL('../../remake/data/' + p, import.meta.url), 'utf8'))
const tables = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) tables[k] = read(k + '.json')
tables.build = read('scripts/BUILD_EMC.json')
tables.team = read('scripts/TEAM_EMC.json')
const battle = new BattleBuilder({ tables, strings: read('strings/DUNE_ENG.json') }).build(read('scenarios/' + name + '.json'), Number(name.slice(5)) || 1)
const makeComputer = ({ number, house }) => new ComputerPlayer({ number, house, catalogue: battle.orders.catalogue, seed: house + 1 })
const game = new DuneGame({ makeBattle: () => battle, makeComputer, scenario: () => null, start: { house: battle.houses.all().find((h) => h.brain === 'human').number, mission: 1, scenario: 'test' } })
const player = game.join('check')
const house = battle.houses.get(player.house)
const count = () => {
  const by = {}
  for (const u of battle.units.all()) by[u.house] = (by[u.house] || 0) + 1
  return by
}
console.log(`${name}: player plays ${house.name} (${house.number}), credits ${house.credits}, quota ${house.quota}`)
console.log('units by house', count(), 'structures', battle.structures.all().map((s) => `${s.house}:${tables.structures.types[s.type].name}@${s.tile}`).join(' '))

const yard = battle.structures.all().find((s) => s.house === house.number && s.type === 8)
const orders = []
const plan = [9, 12, 17]
let placed = 0
const events = {}
const started = Date.now()
for (let t = 0; t < seconds * 20; t++) {
  const actions = orders.splice(0)
  // Once the yard has finished something, put it down at the first place it fits near the yard
  if (yard && yard.linked && yard.state === 2) {
    for (let d = 0; d < 400 && !actions.length; d++) {
      const tile = yard.tile + (d % 20 - 10) + 64 * (Math.floor(d / 20) - 10)
      if (tile >= 0 && tile < 4096 && battle.canPlace(house.number, yard.linked.type, tile)) actions.push({ order: 'place', structure: yard.id, tile })
    }
  }
  // Else choose the next of the plan (as the factory window would) and start it (Build it)
  if (yard && !yard.linked && placed < plan.length && battle.structures.get(yard.id)) {
    actions.push({ order: 'choose', structure: yard.id, item: plan[placed] }, { order: 'build', structure: yard.id })
  }
  for (const e of game.tick([{ player: player.number, actions }])) {
    events[e.name] = (events[e.name] || 0) + 1
    if (e.name === 'built' && e.data.type !== 8) placed++
    if (e.name === 'won' || e.name === 'lost') console.log(`tick ${t}: ${e.name}`)
  }
  if (t % (20 * 30) === 0) console.log(`t=${t / 20}s credits ${house.credits} harvested ${house.harvested} power ${house.powerMade}/${house.powerUsed} units`, count())
}
const ms = Date.now() - started
console.log('events', events)
console.log('structures', battle.structures.all().map((s) => `${s.house}:${tables.structures.types[s.type].name}`).join(' '))
console.log(`${seconds * 20} ticks in ${ms} ms (${(ms / seconds / 20).toFixed(2)} ms a tick); snapshot ${JSON.stringify(game.view(player)).length} bytes`)
