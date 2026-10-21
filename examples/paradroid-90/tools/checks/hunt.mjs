// Makes a play that fights: the game (which agrees with the original) driven from the title, its droid
// steered each read toward the nearest robot (one it can see, if any), firing while one is in sight; the input written
// read by read as tools/checks/plays/<name>.json, with a checkpoint every 50 reads. The play is then checked like any
// other (plays.mjs against the original, versus.mjs against the new game).
//
//   node tools/checks/hunt.mjs <name> [reads 1200] [from 300] [press 40]     (press: the read fire is pressed on the
//                                                                             title; a later press starts elsewhere)
//   TAKE=1 ...   the droid closes in on the nearest robot and holds fire still to put its probe on it, then plays the
//                transfer game (fire held, the cursor moved up a row now and then; PATTERN='<passes up>,<passes still>'
//                varies it: '<passes moving>,<passes still>,<way -1 up or 1 down>,<side -1 left or 1 right>'), to take the robot over
//   PREFIX=<play> ...  that play's input first, while it lasts (to reach a transfer game a play already reaches)
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.mjs'
import { Names } from '../../remake/src/Names.js'
import { GameData } from '../../remake/src/GameData.js'
import { Voyage } from '../../remake/game/Voyage.js'

const [name, readsArg = '1200', fromArg = '300', pressArg = '40'] = process.argv.slice(2)
const press = Number(pressArg)
if (!name) throw new Error('usage: hunt.mjs <name> [reads] [from]')
const reads = Number(readsArg)
const from = Number(fromArg)
const root = OriginalGame.root
const read = (file) => fs.readFileSync(path.join(root, 'remake/data', file), 'utf8')
const names = new Names(JSON.parse(read('names.json')))
const data = GameData.read(read)
const state = JSON.parse(read('start.json'))

const inputs = []
let game = null
// A play's input to start with, read by read
const prefix = []
if (process.env.PREFIX) {
  const p = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', process.env.PREFIX + '.json'), 'utf8'))
  for (const [n, x, y, fire] of p.input) for (let i = 0; i < n; i++) prefix.push({ x, y, fire: !!fire })
}
const stick = {
  read () {
    const n = inputs.length
    let input = { x: 0, y: 0, fire: n >= press && n < press + 3 }
    if (game.mode === 'transfer') input = contest(n)
    else if (n < prefix.length && n < from) input = prefix[n]
    else if (n >= from) input = process.env.TAKE ? close(game.witness()) : choose(game.witness())
    inputs.push(input)
    return input
  }
}

// The transfer game: fire held, the cursor moved up a row now and then
const [up, still, way = -1, side = 0] = (process.env.PATTERN || '2,6').split(',').map(Number)
function contest (n) {
  const y = n % (up + still) < up ? way : 0
  return { x: side, y, fire: true }
}

// Toward the nearest seen robot until close, then fire held with the stick still (the probe put out)
function close (w) {
  if (!w.droid || !w.robots.length) return { x: 0, y: 0, fire: false }
  const seen = w.robots.filter((r) => !r.hidden)
  const pool = seen.length ? seen : w.robots
  const d = (r) => Math.hypot(r.x - w.droid.x, r.y - w.droid.y)
  const t = pool.reduce((a, b) => (d(b) < d(a) ? b : a))
  if (d(t) < 36 && seen.length) return { x: 0, y: 0, fire: true }
  const dx = t.x - w.droid.x
  const dy = t.y - w.droid.y
  return { x: Math.abs(dx) > 4 ? Math.sign(dx) : 0, y: Math.abs(dy) > 4 ? Math.sign(dy) : 0, fire: false }
}

// Toward the nearest robot (a seen one first); fire while one is seen
function choose (w) {
  if (!w.droid || !w.robots.length) return { x: 0, y: 0, fire: false }
  const seen = w.robots.filter((r) => !r.hidden)
  const pool = seen.length ? seen : w.robots
  const d = (r) => Math.hypot(r.x - w.droid.x, r.y - w.droid.y)
  const t = pool.reduce((a, b) => (d(b) < d(a) ? b : a))
  const dx = t.x - w.droid.x
  const dy = t.y - w.droid.y
  const x = Math.abs(dx) > 8 ? Math.sign(dx) : 0
  const y = Math.abs(dy) > 8 ? Math.sign(dy) : 0
  return { x, y: x === 0 && y === 0 ? 1 : y, fire: seen.length > 0 }
}

game = new Voyage({ state, names, data, stick })
for (let t = 0; t < 40000 && inputs.length <= reads; t++) game.tick([{ player: 1 }])

// The input, read by read, run together
const input = []
for (const s of inputs.slice(0, reads + 1)) {
  const last = input[input.length - 1]
  const v = [s.x, s.y, s.fire ? 1 : 0]
  if (last && last[1] === v[0] && last[2] === v[1] && last[3] === v[2]) last[0]++
  else input.push([1, ...v])
}
const checkpoints = []
for (let r = from; r <= reads; r += 50) checkpoints.push(r)
const play = { about: `fire on the title at read ${press}, the droid hunting robots from read ${from} (made by hunt.mjs)`, input, keys: [], checkpoints }
fs.writeFileSync(path.join(root, 'tools/checks/plays', name + '.json'), JSON.stringify(play) + '\n')
const w = game.witness()
console.log(`${name}: ${reads} reads; score ${w.player.score}, energy ${w.player.energy}, form ${w.player.form}, deck ${w.player.deck}, robots ${w.robots.length}, droid ${w.droid ? 'there' : 'gone'}, transfers ${game.first.player.transfers}`)
