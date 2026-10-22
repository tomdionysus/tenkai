// The chip memory of the original at a moment of play, read from a save state of the Amiga kit's emulator
// (build/states/<name>.state): the kit pickles the machine, its chip memory as one string of bytes, which this finds
// by its header (opcode B, a 4-byte length of 512 KB) without unpickling anything else.

import fs from 'fs'

/** The Amiga's chip memory: 512 KB. */
export const CHIP = 0x80000

/** Chip memory, big-endian reads. */
export class Memory {
  declare bytes: Uint8Array

  constructor (bytes: Uint8Array) {
    this.bytes = bytes
  }

  /** The chip memory saved in a state file. */
  static fromState (path: string): Memory {
    const file = fs.readFileSync(path)
    const header = Buffer.from([0x42, 0x00, 0x00, 0x08, 0x00])
    const at = file.indexOf(header)
    if (at < 0) throw new Error(path + ': no 512 KB string of bytes in the state')
    return new Memory(new Uint8Array(file.buffer, file.byteOffset + at + header.length, CHIP))
  }

  b (a: number): number { return this.bytes[a & (CHIP - 1)] }
  sb (a: number): number { const v = this.b(a); return v & 0x80 ? v - 0x100 : v }
  w (a: number): number { return (this.b(a) << 8) | this.b(a + 1) }
  sw (a: number): number { const v = this.w(a); return v & 0x8000 ? v - 0x10000 : v }
  l (a: number): number { return ((this.w(a) << 16) | this.w(a + 2)) >>> 0 }
}
