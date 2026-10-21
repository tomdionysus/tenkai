// Three stat bars (health, power or stamina, morale) as the original draws them: each bar's shown length
// steps towards value / 2 every time it is drawn, by 4 while more than 8 away, by 1 when 1 away, else by
// 2, so a bar grows or shrinks from wherever it was last shown. One instance is shared by every screen that shows
// bars (the information screen and the officer dossier), as the original shares its table of shown lengths.

/** A bar's colours: the palette numbers of rows 0-2 and of rows 3-8. */
export interface BarColours {
  top: number
  lower: number
}

export class StatBars {
  declare colours: BarColours[]
  declare lengths: number[]

  /**
   * @param colours Per bar, the palette numbers of rows 0-2 and rows 3-8
   */
  constructor (colours: BarColours[]) {
    this.colours = colours
    this.lengths = [0, 0, 0]
  }

  /**
   * Step the shown lengths towards `stats` (0-255 each) and draw the bars from (x, ys[k]) rightwards through
   * `set(x, y, colour)`: whole 16-pixel groups, the last one drawn up to the length and cleared after it, rows
   * 0-8 (row 9 untouched).
   */
  draw (stats: ArrayLike<number>, x: number, ys: ArrayLike<number>, set: (x: number, y: number, colour: number) => void): void {
    this.colours.forEach((colours, k) => {
      const target = (stats[k] & 0xff) >> 1
      let shown = this.lengths[k]
      const d = shown - target
      if (d) {
        const step = Math.abs(d) > 8 ? 4 : Math.abs(d) === 1 ? 1 : 2
        shown += d < 0 ? step : -step
      }
      this.lengths[k] = shown &= 0xff
      const end = x + (shown >> 4) * 16 + 16
      for (let px = x; px < end; px++) {
        for (let r = 0; r < 9; r++) set(px, ys[k] + r, px - x < shown ? (r < 3 ? colours.top : colours.lower) : 0)
      }
    })
  }
}
