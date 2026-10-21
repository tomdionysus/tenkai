// Coverage of the original for the listing: boots to play with coverage on, plays seeded joystick commands, and adds
// every instruction address run to build/coverage.txt (rd.py --code). Runs accumulate.
//
//   npx tsx tools/coverage.ts [seed 1] [frames 20000]
import path from 'path'
import { OriginalGame } from './checks/OriginalGame.ts'
import { SeededSticks } from './checks/SeededSticks.ts'

const [seed = '1', frames = '20000'] = process.argv.slice(2)
const game = await new OriginalGame().start()
await game.send('cover on')
await game.play()
const sticks = new SeededSticks(Number(seed))
for (let f = 0; f < Number(frames);) {
  const c = sticks.command()
  await game.send('joy ' + c.direction)
  await game.send('fire ' + (c.fire ? 1 : 0))
  await game.send('run ' + c.frames)
  f += c.frames
}
await game.send('shot ' + path.join(OriginalGame.root, 'build/shots/coverage-' + seed + '.png'))
console.log(await game.send('coverage ' + path.join(OriginalGame.root, 'build/coverage.txt')))
await game.stop()
