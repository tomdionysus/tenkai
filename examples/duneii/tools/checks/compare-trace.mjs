// The remake's battle against a trace of the original (original-trace.mjs): the same scenario run, units matched by
// creation order, compared on the game timer (the original's 50 a second against the remake's ticks); prints, for
// each sample, the units that differ in position (tiles) or facing.
//
//   node examples/duneii/tools/checks/compare-trace.mjs <trace.jsonl> [ticks-a-second 20]
import fs from 'fs'
const R = new URL('../../', import.meta.url).pathname
const { BattleBuilder } = await import(R + 'common/BattleBuilder.js')
const { DuneGame } = await import(R + 'common/DuneGame.js')
const { ComputerPlayer } = await import(R + 'common/ComputerPlayer.js')
const read = (p) => JSON.parse(fs.readFileSync(R + 'data/' + p, 'utf8'))
const tables = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap']) tables[k] = read(k + '.json')
const battle = new BattleBuilder({ tables }).build(read('scenarios/SCENA001.json'), 1)
const makeComputer = ({ number, house }) => new ComputerPlayer({ number, house, catalogue: battle.orders.catalogue, seed: house + 1 })
const game = new DuneGame({ makeBattle: () => battle, makeComputer, scenario: () => null, start: { house: battle.houses.all().find((h) => h.brain === 'human').number, mission: 1, scenario: 'test' } })
const rate = Number(process.argv[3] || 20)
const trace = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse)
const first = trace[0].units[0].index
let ticks = 0
for (const s of trace) {
  const want = Math.round(s.timer / 50 * rate)
  while (ticks < want) { game.step ? game.step() : battle.tick(); ticks++ }
  const rows = []
  for (const o of s.units) {
    const u = battle.units.get(o.index - first + 1)
    if (!u) { rows.push(o.index + ':gone'); continue }
    const d = Math.max(Math.abs(u.x - o.x), Math.abs(u.y - o.y))
    if (d || u.facing !== o.facing) rows.push(o.index + ':d' + (d / 256).toFixed(1) + (u.facing !== o.facing ? ' f' + u.facing + '/' + o.facing : ''))
  }
  console.log('timer', s.timer, 'tick', ticks, rows.join('  '))
}
