// A way of reading a mob's fields other than whole: `signed` (a field as a signed number), `whole` (a position's or
// velocity's whole part, the high half of its 16.16), `signedWhole`, `high` and `low` (a 16-bit field's two 8-bit halves, a heading's
// turn and its fine part). Each field is a property of the view, read and set through the mob.

const PARTS = {
  signed: { get: (v, size) => size === 2 ? (v << 16) >> 16 : v | 0, set: (v, n) => n },
  whole: { get: (v) => v >>> 16, set: (v, n) => ((n & 0xffff) * 0x10000 + (v & 0xffff)) },
  signedWhole: { get: (v) => v >> 16, set: (v, n) => ((n & 0xffff) * 0x10000 + (v & 0xffff)) },
  high: { get: (v) => (v >> 8) & 0xff, set: (v, n) => ((n & 0xff) << 8) | (v & 0xff) },
  low: { get: (v) => v & 0xff, set: (v, n) => (v & 0xff00) | (n & 0xff) }
}

export class MobPart {
  /**
   * @param {Mob} mob
   * @param {string} part one of `MobPart.PARTS`
   */
  constructor (mob, part) {
    this.mob = mob
    this.name = part
    this.part = PARTS[part]
  }

  static get PARTS () { return Object.keys(PARTS) }

  /** Makes each named field a property of every view. */
  static define (names) {
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(MobPart.prototype, name)) continue
      Object.defineProperty(MobPart.prototype, name, {
        configurable: true,
        get () { return this.part.get(this.mob[name], this.mob.layout.field(name).size) },
        set (n) { this.mob[name] = this.part.set(this.mob[name], n) }
      })
    }
  }
}
