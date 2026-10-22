/**
 * The original's chip memory, as the world of its creatures and objects keeps it: the creature slots, the object, the
 * game's variables, the place's people and creatures files and the game's own tables at their addresses. Big-endian,
 * 512 KB; the scripts and routines read and write it as the original's do.
 */
export class Ram {
  static readonly SIZE = 0x80000

  declare bytes: Uint8Array

  constructor () {
    this.bytes = new Uint8Array(Ram.SIZE)
  }

  /** Put data at an address. */
  load (at: number, data: Uint8Array): void {
    this.bytes.set(data.subarray(0, Ram.SIZE - at), at)
  }

  b (a: number): number { return this.bytes[a & (Ram.SIZE - 1)] }
  sb (a: number): number { const v = this.b(a); return v & 0x80 ? v - 0x100 : v }
  w (a: number): number { return (this.b(a) << 8) | this.b(a + 1) }
  sw (a: number): number { const v = this.w(a); return v & 0x8000 ? v - 0x10000 : v }
  l (a: number): number { return ((this.w(a) << 16) | this.w(a + 2)) >>> 0 }

  setB (a: number, v: number): void { this.bytes[a & (Ram.SIZE - 1)] = v & 0xff }
  setW (a: number, v: number): void { this.setB(a, v >> 8); this.setB(a + 1, v) }
  setL (a: number, v: number): void { this.setW(a, v >>> 16); this.setW(a + 2, v & 0xffff) }
}
