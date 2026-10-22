import type { Kind, Turns } from './creatures/Kind.ts'
import type { Ram } from './Ram.ts'

/**
 * One of the twelve creature slots, a view on its $7A bytes of the original's memory (notes/creatures.md): where it
 * is (the original's camera values), its frame and size, how it fights, where its script is. The slot is free when
 * its x is 0. Fields the original uses as it likes (the scratch of the routines) are read and written by offset.
 */
export class Creature {
  static readonly BYTES = 0x7a

  declare ram: Ram
  /** The slot's address */
  declare at: number
  /** For a creature of a kind written again as a class: the kind, what it does now, and what touching the hero
   * does (nothing of its own, or a behaviour); the script fields are then unused */
  declare kind: Kind | null
  declare behaviour: Turns | null
  declare touchScript: (() => Turns) | null

  constructor (ram: Ram, at: number) {
    this.ram = ram
    this.at = at
    this.kind = null
    this.behaviour = null
    this.touchScript = null
  }

  get used (): boolean { return this.x !== 0 }

  get x (): number { return this.ram.w(this.at) }
  set x (v: number) { this.ram.setW(this.at, v) }
  get y (): number { return this.ram.w(this.at + 2) }
  set y (v: number) { this.ram.setW(this.at + 2, v) }
  /** Width in bytes (8 pixels each), height in lines */
  get w (): number { return this.ram.w(this.at + 4) }
  set w (v: number) { this.ram.setW(this.at + 4, v) }
  get h (): number { return this.ram.w(this.at + 6) }
  set h (v: number) { this.ram.setW(this.at + 6, v) }
  get damage (): number { return this.ram.b(this.at + 8) }
  set damage (v: number) { this.ram.setB(this.at + 8, v) }
  /** 0 hittable, 1 not hittable, -1 frames without a header */
  get mode (): number { return this.ram.sb(this.at + 9) }
  set mode (v: number) { this.ram.setB(this.at + 9, v) }
  get energy (): number { return this.ram.sb(this.at + 0xa) }
  set energy (v: number) { this.ram.setB(this.at + 0xa, v) }
  /** Frames left of its hit flash */
  get flash (): number { return this.ram.b(this.at + 0xb) }
  set flash (v: number) { this.ram.setB(this.at + 0xb, v) }
  /** Where its script goes on next frame */
  get pc (): number { return this.ram.l(this.at + 0xc) }
  set pc (v: number) { this.ram.setL(this.at + 0xc, v) }
  get frame (): number { return this.ram.l(this.at + 0x10) }
  set frame (v: number) { this.ram.setL(this.at + 0x10, v) }
  get death (): number { return this.ram.l(this.at + 0x14) }
  get flag (): number { return this.ram.b(this.at + 0x18) }
  set flag (v: number) { this.ram.setB(this.at + 0x18, v) }
  /** A message shown when the hero comes near */
  get message (): number { return this.ram.l(this.at + 0x1e) }
  set message (v: number) { this.ram.setL(this.at + 0x1e, v) }
  /** Its talk, and the offers it takes (the commands talk and special) */
  get talk (): number { return this.ram.l(this.at + 0x22) }
  set talk (v: number) { this.ram.setL(this.at + 0x22, v) }
  get offers (): number { return this.ram.l(this.at + 0x72) }
  set offers (v: number) { this.ram.setL(this.at + 0x72, v) }
  get returnB (): number { return this.ram.l(this.at + 0x54) }
  set returnB (v: number) { this.ram.setL(this.at + 0x54, v) }
  get returnA (): number { return this.ram.l(this.at + 0x58) }
  set returnA (v: number) { this.ram.setL(this.at + 0x58, v) }
  get countB (): number { return this.ram.sw(this.at + 0x5c) }
  set countB (v: number) { this.ram.setW(this.at + 0x5c, v) }
  get countA (): number { return this.ram.sw(this.at + 0x5e) }
  set countA (v: number) { this.ram.setW(this.at + 0x5e, v) }
  /** Its kill flag's number */
  get kill (): number { return this.ram.w(this.at + 0x60) }
  /** Where it is removed: a camera x with a y range, twice, and its own x */
  get remove (): Array<{ x: number, y: [number, number] }> {
    const r = this.ram
    return [
      { x: r.w(this.at + 0x62), y: [r.w(this.at + 0x6a), r.w(this.at + 0x6c)] },
      { x: r.w(this.at + 0x64), y: [r.w(this.at + 0x6e), r.w(this.at + 0x70)] }
    ]
  }
  /** One of the two removals changed (0 or 1): its camera x and y range. */
  removal (n: number, x: number, from: number, to: number): void {
    const r = this.ram
    r.setW(this.at + (n ? 0x64 : 0x62), x)
    r.setW(this.at + (n ? 0x6e : 0x6a), from)
    r.setW(this.at + (n ? 0x70 : 0x6c), to)
  }

  get removeAt (): number { return this.ram.w(this.at + 0x66) }
  get ground (): boolean { return this.ram.b(this.at + 0x68) !== 0 }
  set ground (v: boolean) { this.ram.setB(this.at + 0x68, v ? 1 : 0) }
  /** Its touch script: 0 none, -1 harmful once without one */
  get touch (): number { return this.ram.l(this.at + 0x76) }
  set touch (v: number) { this.ram.setL(this.at + 0x76, v) }

  /** Empty the slot. */
  free (): void {
    this.x = 0
    this.kind = null
    this.behaviour = null
    this.touchScript = null
  }
}
