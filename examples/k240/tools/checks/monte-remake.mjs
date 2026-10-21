// Monte Carlo runs of the remake, from the same random states as the original's runs (monte-original.mjs logs the
// state where the original lays the belt out; the remake's generator is seeded with it, so each run starts with the
// original's belt): scenario 1, the player doing nothing but reading the messages (and the play's actions on their
// days, if the original's run had one), the aliens' facts read as OriginalAliens reads the original's. Each run is
// <out-dir>/remake-<k>.jsonl, the original's run's header first.
//
//   node tools/checks/monte-remake.mjs <out-dir> [days 260] [every 5]      (a run for each original-<k>.jsonl there)
import fs from 'fs'
import path from 'path'
import { GameData } from '../../remake/src/GameData.js'
import { K240Game } from '../../remake/game/K240Game.js'
import { PlayActions } from './PlayActions.mjs'

const [out, days = '260', every = '5'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-remake.mjs <out-dir> [days] [every]')
  process.exit(2)
}
const data = GameData.read((f) => fs.readFileSync(new URL('../../remake/data/' + f, import.meta.url), 'utf8'))

/** The aliens' facts in the remake, as OriginalAliens gives them for the original. */
const facts = (world) => {
  const home = world.belt.slots.find((a) => a && a.home)
  const out = { money: world.corporation.money, playerColonies: world.colonies.length, known: !!(home && home.knownToAliens), aliens: [], ships: {}, away: 0 }
  const alienSlots = new Set()
  for (const a of world.alienColonies) {
    alienSlots.add(a.slot)
    const built = {}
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
    const sum = (list) => list.reduce((x, y) => x + y, 0)
    out.aliens.push({ slot: a.slot, population: a.colony.population, built, standing, going, store: sum(a.colony.missiles), queue: sum(a.colony.launchQueue) })
  }
  for (const s of world.space.ships) {
    if (s.owner !== 'alien') continue
    out.ships[s.code] = (out.ships[s.code] || 0) + 1
    if (!alienSlots.has(s.at)) out.away++
  }
  return out
}

const runs = fs.readdirSync(out).filter((f) => /^original-\d+\.jsonl$/.test(f))
for (const f of runs) {
  const k = f.match(/\d+/)[0]
  const header = JSON.parse(fs.readFileSync(path.join(out, f), 'utf8').split('\n')[0])
  const actions = new PlayActions(header.play)
  const game = new K240Game({ data, seed: parseInt(header.state, 16) })
  const player = game.join('idle')
  game.act(player, { type: 'scenario', scenario: 1 })
  game.act(player, { type: 'start' })
  game.act(player, { type: 'play' })
  const world = game.world
  game.act(player, { type: 'watch', slot: world.current })
  const lines = [JSON.stringify(header)]
  let last = 0
  while (world.clock.days < Number(days) && game.phase === 'playing') {
    while (world.corporation.messages.length) game.act(player, { type: 'read', id: world.corporation.messages[0].id })
    game.tick([])
    if (world.clock.days === last) continue
    last = world.clock.days
    actions.doIn(game, player, last)
    const line = { day: last, counter: world.aliens.counter }
    const ended = game.phase !== 'playing' || !world.colonies.some((a) => a.home)
    if (last % Number(every) === 0 || ended) line.facts = facts(world)
    lines.push(JSON.stringify(line))
    if (ended) break
  }
  fs.writeFileSync(path.join(out, 'remake-' + k + '.jsonl'), lines.join('\n') + '\n')
  console.log('run ' + k + ' state ' + header.state + ': ' + last + ' days, ' + game.phase)
}
