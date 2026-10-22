// Shadow of the Beast II's intro: the first stage (disk 1 $2C00, $28200 bytes, loaded to $2B0), which holds the
// intro's player ($7AE) and its first part from $16C04, and the second part, read over the first at $16C04 at frame
// 885 (disk 1 $2ADA4, $48DDC bytes). Each part is a script and the animations it plays (notes/intro.md).
//
// Writes:
//
//   data/intro/stage.bin    the first stage, to be loaded at $2B0
//   data/intro/part2.bin    the second part, to be loaded at $16C04
//
//   npx tsx tools/intro.ts

import fs from 'fs'
import path from 'path'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const FIRST_STAGE = { at: 0x2c00, length: 0x28200, to: 0x2b0 }
const SECOND = { at: 0x2ada4, length: 0x48ddc }

const disk = fs.readFileSync(path.join(GAME, 'original', 'disk1.adf'))
const out = path.join(GAME, 'data', 'intro')
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, 'stage.bin'), disk.subarray(FIRST_STAGE.at, FIRST_STAGE.at + FIRST_STAGE.length))
fs.writeFileSync(path.join(out, 'part2.bin'), disk.subarray(SECOND.at, SECOND.at + SECOND.length))
console.log('first stage: ' + FIRST_STAGE.length + ' bytes, second part: ' + SECOND.length + ' bytes')
