// Lists an object script from the program image: its init list (field offset and value pairs, ended by the record's
// size), then its instructions in a straight line: address, operation number and name, operands, and the target
// address for operations whose operand is relative to the instruction. Linear: tables between scripts list as
// nonsense, as a linear disassembly does.
//
//   npx tsx tools/scripts.ts <address hex> [instructions 80] [--no-init]
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const image = fs.readFileSync(path.join(root, 'build/image.bin'))
// names.json as written: the fields' offsets are numbers
const names = JSON.parse(fs.readFileSync(path.join(root, 'data/names.json'), 'utf8')) as { fields: Record<string, number> }
const fieldBy: Record<number, string> = Object.fromEntries(Object.entries(names.fields).map(([k, v]) => [v, k]))
const w = (a: number): number => image.readUInt16BE(a - 0x1000)
const sw = (a: number): number => image.readInt16BE(a - 0x1000)
const l = (a: number): number => image.readUInt32BE(a - 0x1000)
const [start, count = '80'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
let at = parseInt(start, 16)
const hex = (v: number): string => '$' + (v >>> 0).toString(16)
if (!process.argv.includes('--no-init')) {
  for (;;) {
    let off = w(at); at += 2
    while (off & 0x8000) {
      const o = ~off & 0xffff
      console.log(`  init ${fieldBy[o] || hex(o)} = ${hex(l(at))} (long)`); at += 4
      off = w(at); at += 2
    }
    if (off === 0x9e) break
    console.log(`  init ${fieldBy[off] || hex(off)} = ${hex(w(at))}`); at += 2
  }
}
// Operations whose first operand (a) or second (b) is an offset from the instruction
const REL_A = new Set([0x05, 0x10, 0x11, 0x12, 0x17, 0x1f, 0x20, 0x21, 0x2f, 0x49, 0x4f, 0x51, 0x56, 0x58, 0x59, 0x8d, 0x8e])
const REL_B = new Set([0x15, 0x16, 0x23])
for (let i = 0; i < Number(count); i++) {
  const word = w(at)
  const op = (word & 0x3fc) >> 2
  const n = word & 3
  const ops = []
  for (let k = 0; k < n; k++) ops.push(sw(at + 2 + k * 2))
  let note = ''
  if (REL_A.has(op) && n >= 1) note = ` -> ${hex(at + ops[0])}`
  if (REL_B.has(op) && n >= 2) note = ` -> ${hex(at + ops[1])}`
  console.log(`${hex(at)}  op ${op.toString(16).padStart(2, '0')}${word & 0x8000 ? '*' : ' '} ${ops.map((v) => hex(v & 0xffff)).join(' ')}${note}`)
  at += 2 + n * 2
}
