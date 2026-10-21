// Coverage of the original along a flow-check plan (tools/checks/plans): the title's fire at reads 40-42, the plan's
// stick and fire a read at a time from the first play read, then seeded joystick commands for a number of frames
// (to play through what the plan leads to: the transfer game, a lift); every instruction run is added to
// build/coverage.txt (rd.py --code).
//
//   npx tsx tools/coverage-plan.ts <plan> [seed 1] [frames 3000]
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './checks/OriginalGame.ts'
import { SeededSticks } from './checks/SeededSticks.ts'

const STICKS: Record<string, [number, number]> = { still: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], upleft: [-1, -1], upright: [1, -1], downleft: [-1, 1], downright: [1, 1] }
const PLAY_FROM = 250
const [name, seed = '1', frames = '3000'] = process.argv.slice(2)
const reads: { stick: string | undefined, fire: boolean }[] = []
for (let k = 0; k < PLAY_FROM; k++) reads.push({ stick: 'still', fire: k >= 40 && k < 43 })
for (const [n, x, y, fire] of JSON.parse(fs.readFileSync(path.join(OriginalGame.root, `tools/checks/plans/${name}.json`), 'utf8')) as [number, number, number, number][]) {
  const stick = Object.keys(STICKS).find((k) => STICKS[k][0] === x && STICKS[k][1] === y)
  for (let i = 0; i < n; i++) reads.push({ stick, fire: !!fire })
}
const game = await new OriginalGame().start()
await game.send('cover on')
await game.send('run 900'); await game.send('click')
let r = await game.send('runto 9982 2000')
if (!r.includes(' reached')) throw new Error(r)
for (const [i, s] of reads.entries()) {
  r = await game.send('runto b8ea 2000')
  if (!r.includes(' reached')) throw new Error('read ' + i + ': ' + r)
  await game.send('joy ' + s.stick)
  await game.send('fire ' + (s.fire ? 1 : 0))
}
const sticks = new SeededSticks(Number(seed))
for (let f = 0; f < Number(frames);) {
  const c = sticks.command()
  await game.send('joy ' + c.direction)
  await game.send('fire ' + (c.fire ? 1 : 0))
  await game.send('run ' + c.frames)
  f += c.frames
}
await game.send('shot ' + path.join(OriginalGame.root, `build/shots/coverage-${name}-${seed}.png`))
console.log(await game.send('coverage ' + path.join(OriginalGame.root, 'build/coverage.txt')))
await game.stop()
