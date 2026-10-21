// For checking the game: the scripts build (see ScriptsBuild, which agrees with the original on every play) and the
// game (server/game) given a play's input, their witnesses and their count of random numbers drawn compared at
// every read, the first difference reported. In Node alone, so it is quick; the emulator's plays stay the gate.
//
//   npx tsx tools/checks/versus.ts [play] [reads]       (default start, its last checkpoint or its `versus` read)
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import { ScriptedStick } from './ScriptedStick.ts'
import { PlayCheck } from './PlayCheck.ts'
import { Names } from '../../common/Names.ts'
import { GameData } from '../../common/GameData.ts'
import { Random } from '../../common/Random.ts'
import { ScriptsBuild } from './ScriptsBuild.ts'
import { ClearedShip } from './ClearedShip.ts'
import { Voyage } from '../../server/game/Voyage.ts'
import type { NamesData, StartState } from '../../common/types.ts'
import type { Witness } from '../../server/game/Voyage.ts'
import type { CheckedGame, Play } from './types.ts'

/** A generator whose draws are counted while it is marked so. */
interface Counted {
  counted?: boolean
  next (): number
}

/** A game whose main generator the check counts: its own, or its world's. */
type CountedGame = CheckedGame & { random?: Counted, world?: { random?: Counted } }

const root = OriginalGame.root
const read = (file: string): string => fs.readFileSync(path.join(root, 'data', file), 'utf8')
// The data files, as the exporters wrote them
const names = new Names(JSON.parse(read('names.json')) as NamesData)
const data = GameData.read(read)
const state = JSON.parse(read('start.json')) as StartState
const [name = 'start', readsArg] = process.argv.slice(2)
const play = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8')) as Play
// A play may run further against the scripts build than its checkpoints against the original (`versus`)
const last = readsArg !== undefined ? Number(readsArg) : (play.versus || Math.max(...play.checkpoints))

// Every read's witness and the random numbers the game's own generator has drawn so far (the game's decks that
// nobody is on draw from generators of their own, which the original has not)
let draws = 0
const scripts = await ScriptsBuild.load()
await ClearedShip.apply(play, scripts)
// Each generator's draw replaced by one that counts it (while marked) and draws as it did
for (const R of [Random, scripts.Random] as { prototype: Counted }[]) {
  const next = R.prototype.next
  R.prototype.next = function (this: Counted): number { if (this.counted) draws++; return next.call(this) }
}
const run = (make: (stick: ScriptedStick) => CountedGame): { read: number, draws: number, witness: Witness }[] => {
  draws = 0
  const looks: { read: number, draws: number, witness: Witness }[] = []
  // Made below, before its first read
  let game = null as unknown as CountedGame
  const stick = new ScriptedStick(Object.assign({}, play, { checkpoints: Array.from({ length: last + 1 }, (_, i) => i) }), (r) => {
    looks.push({ read: r, draws, witness: game.witness() })
  })
  game = make(stick)
  const main = game.random || (game.world && game.world.random)
  if (!main) throw new Error('no generator found to count')
  main.counted = true
  for (let t = 0; t < 40000 && stick.reads <= last; t++) {
    stick.tick()
    game.tick([{ player: 1, keys: stick.keys }])
  }
  return looks
}
const want = run((stick) => scripts.make(stick, play.start))
const got = run((stick) => new Voyage({ state: Object.assign({}, state, play.start), data, names, stick }))
for (const w of want) {
  const g = got.find((l) => l.read === w.read)
  if (!g) { console.log(`read ${w.read}: the game never got there (${got.length} reads)`); process.exit(1) }
  const facts = PlayCheck.differences(w.witness, g.witness)
  if (g.draws !== w.draws) facts.push(`random numbers drawn: ${w.draws} ${g.draws}`)
  if (facts.length) {
    console.log(`read ${w.read}: ${facts.join('; ')}`)
    process.exit(1)
  }
}
console.log(`${name}: the same at every read to ${last}`)
