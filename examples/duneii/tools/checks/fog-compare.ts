// The fog of war at a moment, the original's against the remake's: Atreides mission 1 booted in the kit's a500
// (original-commands.sh) and left to play itself to a game time, its map's uncovered flags read (the 6-byte tiles
// at the pointer $3fe94, bit 3 of byte 4: notes/records.md); the remake's battle (as monte-remake.ts builds it) run
// to the same game time. Prints both counts and a map of the playable area: '#' both uncovered, 'o' only the
// original, 'r' only the remake, '.' neither.
//
//   npx tsx tools/checks/fog-compare.ts [seconds 40] [scenario SCENA001]     (UNITS=1: also both sides'
//                                                                                    units, the tiles only the
//                                                                                    original has, the radii)

import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.ts'
import { DuneRecords } from './DuneRecords.ts'
import { BattleBuilder } from '../../common/BattleBuilder.ts'
import { DuneGame } from '../../common/DuneGame.ts'
import { ComputerPlayer } from '../../common/ComputerPlayer.ts'
import { Campaign } from '../../common/Campaign.ts'
import type { BattleTables, Scenario } from '../../common/types.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const [seconds = '40', scenario = 'SCENA001'] = process.argv.slice(2)
const MAP = 0x3fe94
const TILE = 6
const UNVEILED = 0x08
const timer = Math.round(Number(seconds) * 50)

// The original's uncovered tiles
const a500 = new A500({
  binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
  rom: path.join(process.env.HOME!, 'Amiga/Kickstart 1.3.rom'),
  disks: [path.join(root, 'original/DUNE2-1.ADF'), path.join(root, 'original/DUNE2-2.ADF')]
})
await a500.start()
const original = new Uint8Array(4096)
try {
  await a500.script(execFileSync('sh', [path.join(here, 'original-commands.sh')], { encoding: 'utf8' }))
  const records = new DuneRecords({ a500, hunks: path.join(root, 'build/exe/hunks.bin') })
  await records.locate()
  while (await records.timer() < timer) await a500.send('run 10')
  const map = await a500.long(records.address(MAP))
  const bytes = await a500.peek(map, 4096 * TILE)
  for (let t = 0; t < 4096; t++) original[t] = bytes[t * TILE + 4] & UNVEILED ? 1 : 0
  console.log('original at timer ' + await records.timer())
  if (process.env.UNITS) console.log('original units', (await records.units()).filter((u) => u.onMap).map((u) => `${u.type}/${u.house}@${u.x >> 8},${u.y >> 8}`).join(' '))
} finally {
  await a500.stop()
}

// The remake's, at the same game time
const read = (p: string): unknown => JSON.parse(fs.readFileSync(path.join(root, 'data', p), 'utf8'))
const loaded: Record<string, unknown> = {}
for (const k of ['units', 'structures', 'landscape', 'houses', 'actions', 'iconmap', 'explosions']) loaded[k] = read(k + '.json')
loaded.build = read('scripts/BUILD_EMC.json')
loaded.team = read('scripts/TEAM_EMC.json')
// The game's own exports, as the server loads them
const tables = loaded as unknown as BattleTables
const builder = new BattleBuilder({ tables, strings: read('strings/DUNE_ENG.json') as string[] })
const mission = Campaign.missionOf(scenario) || 1
const battle = builder.build(read('scenarios/' + scenario + '.json') as Scenario, mission)
const human = battle.houses.all().find((h) => h.brain === 'human')
if (!human) throw new Error('no human house in ' + scenario)
const makeComputer = ({ number, house }: { number: number, house: number }) => new ComputerPlayer({ number, house, catalogue: builder.catalogue, seed: house })
const game = new DuneGame({ makeBattle: () => battle, makeComputer, scenario: () => null, start: { house: human.number, mission, scenario } })
while (battle.clock.timer < timer) game.tick([])
const remake = new Uint8Array(4096)
for (let t = 0; t < 4096; t++) remake[t] = battle.landscape.hasSeen(human.number, t) ? 1 : 0
console.log('remake at timer ' + battle.clock.timer)
if (process.env.UNITS) console.log('remake units', battle.units.all().filter((u) => !u.inside).map((u) => `${u.type}/${u.house}@${u.x >> 8},${u.y >> 8}`).join(' '))

const l = battle.view.limits
let both = 0
let onlyOriginal = 0
let onlyRemake = 0
const rows: string[] = []
for (let y = l.y; y < l.y + l.height; y++) {
  let row = ''
  for (let x = l.x; x < l.x + l.width; x++) {
    const t = (y << 6) | x
    if (original[t] && remake[t]) { both++; row += '#' } else if (original[t]) { onlyOriginal++; row += 'o' } else if (remake[t]) { onlyRemake++; row += 'r' } else row += '.'
  }
  rows.push(row)
}
if (process.env.UNITS) { const only: string[] = []; for (let t = 0; t < 4096; t++) if (original[t] && !remake[t]) only.push(`${t & 63},${t >> 6}`); console.log('only the original at', only.join(' ')); console.log('radii', [...new Set(battle.units.all().map((u) => u.type + ':' + builder.catalogue.unit(u.type).fogUncoverRadius))].join(' '), 'yard', builder.catalogue.structure(8).fogUncoverRadius) }
console.log(`uncovered: both ${both}, only the original ${onlyOriginal}, only the remake ${onlyRemake}`)
console.log(rows.join('\n'))
