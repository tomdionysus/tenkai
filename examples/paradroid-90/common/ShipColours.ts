// The ship's palettes as the original makes them when a ship is begun, from the one of six its decks are drawn in:
// the deck's own, the flash's ('other': colours 10-15 blended a quarter of the way to white) and the cleared deck's
// (colours 10-15 darkened, the first most). And a palette shown at a level toward a colour (black for a fade, white
// for the flash shot's glare), as the clients are sent it.

const SHADES = 10 // the colours a ship's palettes differ in, from here up
const COLOURS = 16
const WHITE = 0xfff
const FLASH_WEIGHT = 0xc0
const CLEARED_WEIGHT = 0xaf
const CLEARED_STEP = 0x10
const WHOLE = 0x8000 // a blend's weights out of this
const FULL = 0xff

/** A ship palette's name: the deck's own, the flash's, the cleared deck's. */
export type ShipPaletteName = 'deck' | 'other' | 'cleared'

export class ShipColours {
  declare palettes: number[][]

  /** @param palettes the six palettes a ship is drawn in, 16 colours each ($RGB as hex) */
  constructor (palettes: string[][]) {
    this.palettes = palettes.map((p) => p.map((c) => parseInt(c, 16)))
  }

  /** A ship palette's colours ($RGB numbers) by name: 'deck', 'other' (the flash) or 'cleared'. */
  of (index: number, name: ShipPaletteName): number[] {
    const deck = this.palettes[index] || this.palettes[0]
    switch (name) {
      case 'other': return deck.map((c, i) => (i < SHADES ? c : ShipColours.blend(c, WHITE, FLASH_WEIGHT)))
      case 'cleared': return deck.map((c, i) => (i < SHADES ? c : ShipColours.blend(c, 0, CLEARED_WEIGHT + (i - SHADES) * CLEARED_STEP)))
      default: return deck.slice()
    }
  }

  /** A palette as loaded with a ship palette's shades (colours 10-15) put in, by name. */
  onto (colours: number[], index: number, name: ShipPaletteName): number[] {
    const made = this.of(index, name)
    return colours.map((c, i) => (i < SHADES ? c : made[i]))
  }

  /**
   * The original's blend of two colours, a component at a time: `a` by (weight + 1) / 256 and `b` by what is left,
   * each part rounded down.
   */
  static blend (a: number, b: number, weight: number): number {
    const w = (weight + 1) << 7
    let out = 0
    for (let shift = 8; shift >= 0; shift -= 4) {
      const part = (c: number, by: number): number => Math.floor((((c >> shift) & 15) * by) / WHOLE)
      out |= (part(a, w) + (b ? part(b, WHOLE - w) : 0)) << shift
    }
    return out
  }

  /** Colours shown at a level (0 to 255) toward a colour (black unless given), as the clients take them (hex). */
  static shown (colours: number[], level: number, toward = 0): string[] {
    const to = (c: number, shift: number): number => (c >> shift) & 15
    return colours.slice(0, COLOURS).map((c) => [8, 4, 0].map((shift) => Math.round((to(c, shift) * level + to(toward, shift) * (FULL - level)) / FULL).toString(16)).join(''))
  }
}
