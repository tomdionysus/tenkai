// Where the original spends its time in play, and how often each routine is entered: boots to play, counts
// executions per instruction for a number of frames while the joystick moves, then sums them by the listing's
// routines (headers "; ---- F_xxxx"). A routine entered once a frame over N frames shows "entered N".
//
//   npx tsx tools/hotspots.ts [frames 500] [top 60]
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './checks/OriginalGame.ts'
import { SeededSticks } from './checks/SeededSticks.ts'

const [frames = '500', top = '60'] = process.argv.slice(2)
const root = OriginalGame.root
const game = await new OriginalGame().start()
await game.play()
await game.send('count clear')
await game.send('count on')
const sticks = new SeededSticks(7)
for (let f = 0; f < Number(frames);) {
  const c = sticks.command()
  const n = Math.min(c.frames, Number(frames) - f)
  await game.send('joy ' + c.direction)
  await game.send('fire ' + (c.fire ? 1 : 0))
  await game.send('run ' + n)
  f += n
}
const out = path.join(root, 'build/counts.txt')
await game.send('counts ' + out)
await game.stop()

const counts = new Map(fs.readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split(' ')).map(([a, n]) => [parseInt(a, 16), Number(n)]))
const starts: { name: string, at: number, line: string }[] = []
for (const file of fs.readdirSync(path.join(root, 'listings/game')).sort()) {
  for (const line of fs.readFileSync(path.join(root, 'listings/game', file), 'utf8').split('\n')) {
    const m = /^; ---- (\S+)/.exec(line)
    if (m) starts.push({ name: m[1], at: parseInt(m[1].replace(/^[A-Z]_/, ''), 16) || 0, line })
  }
}
starts.sort((a, b) => a.at - b.at)
const rows = starts.map((s, i) => {
  const end = i + 1 < starts.length ? starts[i + 1].at : 0x80000
  let total = 0
  for (const [a, n] of counts) if (a >= s.at && a < end) total += n
  return { name: s.name, total, entered: counts.get(s.at) || 0 }
}).filter((r) => r.total).sort((a, b) => b.total - a.total)
for (const r of rows.slice(0, Number(top))) console.log(r.name.padEnd(12), String(r.total).padStart(10), 'entered', r.entered)
