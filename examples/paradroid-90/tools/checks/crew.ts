// Checks a play for several players on one ship (tools/checks/plays/<name>.json with `players`: [{ input, keys },
// ...], each as a single play's input): the game run with every player's input, and at every read the ship
// checked for being of a piece. Neither the original nor the scripts build has more than one player, so what is
// checked is consistency: each deck's live robots are the ship's count for it, each deck's raiders its raider count,
// every aboard player's droid on its own deck once and on no other, no thing on two decks. It reports the first
// read where one fails, and where each player has been.
//
//   npx tsx tools/checks/crew.ts <play> [reads]
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import { ScriptedStick } from './ScriptedStick.ts'
import { Names } from '../../common/Names.ts'
import { GameData } from '../../common/GameData.ts'
import { Voyage } from '../../server/game/Voyage.ts'
import { Robot } from '../../server/game/Robot.ts'
import type { NamesData, StartState } from '../../common/types.ts'
import type { Play, PlayerPlay } from './types.ts'
import type { Thing } from '../../server/game/Thing.ts'

const root = OriginalGame.root
const read = (file: string): string => fs.readFileSync(path.join(root, 'data', file), 'utf8')
// The data files, as the exporters wrote them
const names = new Names(JSON.parse(read('names.json')) as NamesData)
const data = GameData.read(read)
const state = JSON.parse(read('start.json')) as StartState
const [name, readsArg] = process.argv.slice(2)
const play = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8')) as Play
const reads = Number(readsArg || play.reads || 5000)
// A play of several players gives each its input
const sticks = (play.players as PlayerPlay[]).map((p) => new ScriptedStick({ input: p.input, keys: p.keys || [], checkpoints: [] }, () => {}))
const game = new Voyage({ state, data, names, stick: sticks, players: sticks.length })

// What is wrong with the ship now (none: an empty list)
function faults (): string[] {
  const out: string[] = []
  const ship = game.ship
  if (!ship.live) return out
  const seen = new Map<Thing, number>()
  ship.decks.forEach((deck, n) => {
    for (const t of deck.things.list) {
      if (seen.has(t)) out.push(`a ${t.constructor.name} on decks ${seen.get(t)} and ${n}`)
      seen.set(t, n)
    }
    const robots = deck.things.list.filter((t): t is Robot => t instanceof Robot && !t.ended)
    const listed = robots.filter((r) => r.kind !== 'raider' && !r.dying && !r.ending && !r.prober).length
    if (listed !== ship.robots[n]) out.push(`deck ${n}: ${listed} robots, the ship counts ${ship.robots[n]}`)
    // A raider counts from its first turn coming aboard (a listed one from its second), until it dies or is gone
    const raiders = robots.filter((r) => ((r.kind === 'raider' && r.behaviour) || (r.kind === 'listedRaider' && r.phase)) && !r.dying).length
    if (raiders !== deck.raiders) out.push(`deck ${n}: ${raiders} raiders, it counts ${deck.raiders}`)
  })
  game.voyagers.forEach((v, i) => {
    if (!v.aboard || !v.droid || v.droid.ended) return
    ship.decks.forEach((deck, n) => {
      const here = deck.things.list.filter((t) => t === v.droid).length
      const want = deck === v.deck ? 1 : 0
      if (here !== want) out.push(`player ${i + 1}'s droid ${here} times on deck ${n}`)
    })
  })
  return out
}

let last = ''
let bad = null
for (let t = 0; t < 300000 && sticks[0].reads <= reads; t++) {
  sticks.forEach((s) => s.tick())
  game.tick(sticks.map((s, i) => ({ player: i + 1, keys: s.keys })))
  const where = game.voyagers.map((v, i) => `${i + 1}: ${v.mode} deck ${v.deck ? v.deck.number : '-'}`).join(', ')
  if (where !== last) {
    console.log(`read ${sticks[0].reads}: ${where}`)
    last = where
  }
  const f = faults()
  if (f.length) {
    bad = `read ${sticks[0].reads}: ${f.join('; ')}`
    break
  }
}
console.log(bad || `${name}: of a piece at every read to ${reads}`)
process.exit(bad ? 1 : 0)
