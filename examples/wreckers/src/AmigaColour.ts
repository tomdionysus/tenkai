// Colours as the original keeps them (4 bits each of red, green and blue).

export class AmigaColour {
  /** Colours as the original stores them ('ACE': 4 bits each of red, green, blue) as 48 numbers 0-15. */
  static components (hexes: readonly (string | number)[]): number[] {
    const out: number[] = []
    for (const h of hexes) {
      const v = typeof h === 'number' ? h : parseInt(h, 16)
      out.push((v >> 8) & 15, (v >> 4) & 15, v & 15)
    }
    return out
  }
}
