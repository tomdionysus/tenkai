// A way of reading a mob's fields other than whole: `signed` (a field as a signed number), `whole` (a position's or
// velocity's whole part, the high half of its 16.16), `signedWhole`, `high` and `low` (a 16-bit field's two 8-bit halves, a heading's
// turn and its fine part). Each field is a property of the view, read and set through the mob.

import type { Mob, MobNumber } from './Mob.ts'

/** A view's reading of a field (with the field's size) and its writing (the field's new value from a number). */
interface PartRule {
  get (v: number, size: number): number
  set (v: number, n: number): number
}

/** A view's name. */
export type MobPartName = 'signed' | 'whole' | 'signedWhole' | 'high' | 'low'

const PARTS: Record<MobPartName, PartRule> = {
  signed: { get: (v, size) => size === 2 ? (v << 16) >> 16 : v | 0, set: (v, n) => n },
  whole: { get: (v) => v >>> 16, set: (v, n) => ((n & 0xffff) * 0x10000 + (v & 0xffff)) },
  signedWhole: { get: (v) => v >> 16, set: (v, n) => ((n & 0xffff) * 0x10000 + (v & 0xffff)) },
  high: { get: (v) => (v >> 8) & 0xff, set: (v, n) => ((n & 0xff) << 8) | (v & 0xff) },
  low: { get: (v) => v & 0xff, set: (v, n) => (v & 0xff00) | (n & 0xff) }
}

/** Every number field of the mob, read and set this way. */
export interface MobPart extends Record<MobNumber, number> {}

export class MobPart {
  declare mob: Mob
  declare name: MobPartName
  declare part: PartRule

  /**
   * @param mob
   * @param part one of `MobPart.PARTS`
   */
  constructor (mob: Mob, part: MobPartName) {
    this.mob = mob
    this.name = part
    this.part = PARTS[part]
  }

  static get PARTS (): MobPartName[] { return Object.keys(PARTS) as MobPartName[] }

  /** Makes each named field a property of every view. */
  static define (names: string[]): void {
    for (const name of names) {
      // The names are the mob's number fields (see Mob.define)
      const field = name as MobNumber
      if (Object.prototype.hasOwnProperty.call(MobPart.prototype, name)) continue
      Object.defineProperty(MobPart.prototype, name, {
        configurable: true,
        get (this: MobPart): number { return this.part.get(this.mob[field], this.mob.layout.field(name).size) },
        set (this: MobPart, n: number) { this.mob[field] = this.part.set(this.mob[field], n) }
      })
    }
  }
}
