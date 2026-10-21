// The memory the server's game starts from: the original booted (the crackers' intro clicked away) to the start of
// its title (where the game loop begins), its chip and slow memory saved as remake/data/start/chip.bin and slow.bin.
// Everything from there on is the remake's own code.
//
//   node tools/export/start.mjs
import fs from 'fs'
import path from 'path'
import { OriginalGame } from '../checks/OriginalGame.mjs'

const out = path.join(OriginalGame.root, 'remake/data/start')
fs.mkdirSync(out, { recursive: true })
const game = await new OriginalGame().start()
await game.send('run 900')
await game.send('click')
const r = await game.send('runto 9982 2000')
if (!r.includes(' reached')) throw new Error(r)
await game.send(`dump 0 80000 ${path.join(out, 'chip.bin')}`)
await game.send(`dump c00000 80000 ${path.join(out, 'slow.bin')}`)
await game.stop()
console.log('remake/data/start/chip.bin and slow.bin (at the start of the title)')
