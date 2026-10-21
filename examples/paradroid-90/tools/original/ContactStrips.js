// The contact test's two strips of 32-bit masks, one across the deck's view and one down the deck, a mask every four
// pixels: bit n set where the object in contact slot n has its box. Places are pixel offsets (multiples of 4).

const ACROSS = 112
const DOWN = 400

export class ContactStrips {
  /** @param {object} values { across: [masks], down: [masks] } */
  constructor ({ across = [], down = [] } = {}) {
    this.across = new Uint32Array(ACROSS)
    this.down = new Uint32Array(DOWN)
    this.across.set(across.slice(0, ACROSS))
    this.down.set(down.slice(0, DOWN))
  }

  static get ACROSS () { return ACROSS }
  static get DOWN () { return DOWN }

  // A strip's index for a pixel offset; off the strip is a mistake in the remake
  static index (strip, at) {
    const i = at >> 2
    if (i < 0 || i >= strip.length) throw new Error('off the contact strip at ' + at)
    return i
  }

  mask (strip, at) { return strip[ContactStrips.index(strip, at)] }
  and (strip, at, mask) { strip[ContactStrips.index(strip, at)] &= mask }
  or (strip, at, mask) { strip[ContactStrips.index(strip, at)] |= mask }

  clear () {
    this.across.fill(0)
    this.down.fill(0)
  }

  values () { return { across: Array.from(this.across), down: Array.from(this.down) } }
}
