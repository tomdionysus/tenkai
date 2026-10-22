// Shadow of the Beast II's play program as it is copied to $256: the messages, the place messages' table and the
// talk's words that the remake reads where the original keeps them (src/Talk.ts). Disk 1 holds it unpacked at
// $73B80, $9A64 bytes (notes/flow.md).
//
// Writes:
//
//   data/program.bin    the program, to be loaded at $256
//
//   npx tsx tools/program.ts

import fs from 'fs'
import path from 'path'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const AT = 0x73b80
const LENGTH = 0x9a64

const disk = fs.readFileSync(path.join(GAME, 'original', 'disk1.adf'))
fs.writeFileSync(path.join(GAME, 'data', 'program.bin'), disk.subarray(AT, AT + LENGTH))
console.log('program: ' + LENGTH + ' bytes')
