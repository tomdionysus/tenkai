// For writing the new game: the scripts build (see ScriptsBuild, which agrees with the original on every play) and the
// new game (remake/game) given a play's input, their witnesses and their count of random numbers drawn compared at
// every read, the first difference reported. In Node alone, so it is quick; the emulator's plays stay the gate.
//
//   node tools/checks/versus.mjs [play] [reads]       (default start, its last checkpoint or its `versus` read)
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.mjs'
import { ScriptedStick } from './ScriptedStick.mjs'
import { PlayCheck } from './PlayCheck.mjs'
import { Names } from '../../remake/src/Names.js'
import { GameData } from '../../remake/src/GameData.js'
import { Random } from '../../remake/src/Random.js'
import { ScriptsBuild } from './ScriptsBuild.mjs'
import { ClearedShip } from './ClearedShip.mjs'
import { Voyage } from '../../remake/game/Voyage.js'

const root = OriginalGame.root
const read = (file) => fs.readFileSync(path.join(root, 'remake/data', file), 'utf8')
const names = new Names(JSON.parse(read('names.json')))
const data = GameData.read(read)
const state = JSON.parse(read('start.json'))
const [name = 'start', readsArg] = process.argv.slice(2)
const play = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8'))
// A play may run further against the scripts build than its checkpoints against the original (`versus`)
const last = readsArg !== undefined ? Number(readsArg) : (play.versus || Math.max(...play.checkpoints))

// Every read's witness and the random numbers the game's own generator has drawn so far (the new game's decks that
// nobody is on draw from generators of their own, which the original has not)
let draws = 0
const scripts = await ScriptsBuild.load()
await ClearedShip.apply(play, scripts)
for (const R of [Random, scripts.Random]) {
  const next = R.prototype.next
  R.prototype.next = function () { if (this.counted) draws++; return next.call(this) }
}
const run = (make) => {
  draws = 0
  const looks = []
  let game = null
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
  if (!g) { console.log(`read ${w.read}: the new game never got there (${got.length} reads)`); process.exit(1) }
  const facts = PlayCheck.differences(w.witness, g.witness)
  if (g.draws !== w.draws) facts.push(`random numbers drawn: ${w.draws} ${g.draws}`)
  if (facts.length) {
    console.log(`read ${w.read}: ${facts.join('; ')}`)
    process.exit(1)
  }
}
console.log(`${name}: the same at every read to ${last}`)
