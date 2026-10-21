// The plays checked against the original by what the player sees (see PlayCheck): each play's input given to both
// games, their witnesses and screens compared at its checkpoints. Screens and diffs in build/plays/<play>/.
//
//   node tools/checks/plays.mjs [play ...]        (default every play in tools/checks/plays)
//   DRY=1 node tools/checks/plays.mjs play         the remake alone: its witness at each checkpoint
//   GAME=scripts node tools/checks/plays.mjs ...   the scripts build instead (see ScriptsBuild)
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.mjs'
import { PlayCheck } from './PlayCheck.mjs'
import { Names } from '../../remake/src/Names.js'
import { GameData } from '../../remake/src/GameData.js'
import { Voyage } from '../../remake/game/Voyage.js'
import { ScriptsBuild } from './ScriptsBuild.mjs'

const root = OriginalGame.root
const read = (file) => fs.readFileSync(path.join(root, 'remake/data', file), 'utf8')
const names = new Names(JSON.parse(read('names.json')))
const data = GameData.read(read)
const state = JSON.parse(read('start.json'))
// Every play of one player (the plays of several, crew-*, are crew.mjs's), but those that give the start state other
// values or clear the ship (the original's memory is not changed so: they are checked against the scripts build alone)
const given = (name) => { const p = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8')); return p.start || p.cleared }
const plays = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(path.join(root, 'tools/checks/plays')).map((f) => f.replace(/\.json$/, '')).filter((n) => !n.startsWith('crew-') && !given(n)).sort()

let failed = 0
for (const name of plays) {
  const scripts = process.env.GAME === 'scripts' ? await ScriptsBuild.load() : null
  const check = new PlayCheck({ name, names, out: path.join(root, 'build/plays', name), screens: true, game: (stick) => scripts ? scripts.make(stick) : new Voyage({ state, data, names, stick }) })
  const mine = check.remake()
  if (process.env.DRY) {
    for (const l of mine) console.log(`${name} read ${l.read}: ${JSON.stringify(l.witness)}`)
    continue
  }
  const { failed: f, report } = check.compare(await check.original(), mine)
  failed += f
  console.log(`${name}: ${f ? f + ' checkpoints differ' : 'the same'}\n${report}`)
}
process.exit(failed ? 1 : 0)
