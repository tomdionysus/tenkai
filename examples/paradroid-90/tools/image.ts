// The program image for the listing. The executable relocates itself where AmigaDOS loaded it (adding $1000 to
// the longwords a byte-delta table lists: it was assembled at 0), then a stub it leaves at $FF4 copies it to $1000
// and jumps to its start, $257C. This runs the original to the end of that copy (the instruction at $FFA) and saves
// $1000-$4D2F8 as it is then: every pointer relocated, nothing yet run. Writes build/image.bin, its first byte at
// $1000.
//
//   npx tsx tools/image.ts
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './checks/OriginalGame.ts'

const START = 0x1000
const END = 0x4d2f8
const game = await new OriginalGame().start()
await game.send('run 900')
await game.send('click')
const reached = await game.send('runto ffa 1500')
if (!reached.includes(' reached')) throw new Error('the copy to $1000 was not seen: ' + reached)
const image = await game.peek(START, END - START)
await game.stop()
fs.mkdirSync(path.join(OriginalGame.root, 'build'), { recursive: true })
fs.writeFileSync(path.join(OriginalGame.root, 'build/image.bin'), image)
console.log('build/image.bin: $' + START.toString(16) + '-$' + END.toString(16))
