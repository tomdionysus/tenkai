// Monte Carlo runs of the remake, from the same random states as the original's runs (monte-original.ts logs the
// state where the original lays the belt out; the remake's generator is seeded with it, so each run starts with the
// original's belt): scenario 1, the player doing nothing but reading the messages (and the play's actions on their
// days, if the original's run had one), the aliens' facts read as OriginalAliens reads the original's. Each run is
// <out-dir>/remake-<k>.jsonl, the original's run's header first.
//
//   npx tsx tools/checks/monte-remake.ts <out-dir> [days 260] [every 5]      (a run for each original-<k>.jsonl there)
import fs from 'fs'
import path from 'path'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import { PlayActions } from './PlayActions.ts'
import type { Play } from './PlayActions.ts'
import type { AlienColonyFacts, AlienFacts } from './OriginalAliens.ts'
import type { World } from '../../server/game/World.ts'

/** An original run's header: its interrupt delay, its random state where the belt is laid out, its play. */
interface RunHeader {
  delay: number
  state: string
  play: Play | null
}

/** A day of a run: the day, the aliens' decision counter, and every so often the facts. */
interface RunLine {
  day: number
  counter: number
  facts?: AlienFacts
}

const [out, days = '260', every = '5'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-remake.ts <out-dir> [days] [every]')
  process.exit(2)
}
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))

/** The aliens' facts in the remake, as OriginalAliens gives them for the original. */
const facts = (world: World): AlienFacts => {
  const home = world.belt.slots.find((a) => a && a.home)
  // A game under way: the first corporation and space are there
  const out: AlienFacts = { money: world.corporation!.money, playerColonies: world.colonies.length, known: !!(home && home.knownToAliens), aliens: [], ships: {}, away: 0 }
  const alienSlots = new Set<number | null>()
  for (const a of world.alienColonies) {
    alienSlots.add(a.slot)
    const built: AlienColonyFacts['built'] = {}
    let going = 0
    let standing = 0
    for (const b of a.colony.buildings) {
      if (!b.built) {
        going++
        continue
      }
      standing++
      if (!b.uncounted) built[b.type] = (built[b.type] || 0) + 1
    }
    const sum = (list: number[]): number => list.reduce((x, y) => x + y, 0)
    out.aliens.push({ slot: a.slot, population: a.colony.population, built, standing, going, store: sum(a.colony.missiles), queue: sum(a.colony.launchQueue) })
  }
  for (const s of world.space!.ships) {
    if (s.owner !== 'alien') continue
    out.ships[s.code] = (out.ships[s.code] || 0) + 1
    if (!alienSlots.has(s.at)) out.away++
  }
  return out
}

const runs = fs.readdirSync(out).filter((f) => /^original-\d+\.jsonl$/.test(f))
for (const f of runs) {
  // The runs are named by their number
  const k = f.match(/\d+/)![0]
  const header: RunHeader = JSON.parse(fs.readFileSync(path.join(out, f), 'utf8').split('\n')[0])
  const actions = new PlayActions(header.play)
  const game = new K240Game({ data, seed: parseInt(header.state, 16) })
  // The first player always has a seat
  const player = game.join('idle')!
  game.act(player, { type: 'scenario', scenario: 1 })
  game.act(player, { type: 'start' })
  game.act(player, { type: 'play' })
  // Started: the belt is laid out
  const world = game.world!
  game.act(player, { type: 'watch', slot: world.current })
  const lines = [JSON.stringify(header)]
  let last = 0
  while (world.clock.days < Number(days) && game.phase === 'playing') {
    while (world.corporation!.messages.length) game.act(player, { type: 'read', id: world.corporation!.messages[0].id })
    game.tick([])
    if (world.clock.days === last) continue
    last = world.clock.days
    actions.doIn(game, player, last)
    const line: RunLine = { day: last, counter: world.aliens!.counter }
    const ended = game.phase !== 'playing' || !world.colonies.some((a) => a.home)
    if (last % Number(every) === 0 || ended) line.facts = facts(world)
    lines.push(JSON.stringify(line))
    if (ended) break
  }
  fs.writeFileSync(path.join(out, 'remake-' + k + '.jsonl'), lines.join('\n') + '\n')
  console.log('run ' + k + ' state ' + header.state + ': ' + last + ' days, ' + game.phase)
}
