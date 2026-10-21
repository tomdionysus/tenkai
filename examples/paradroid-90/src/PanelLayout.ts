// The panel's sixteen columns (eight pixels each, two a sprite), as the original lays them out every frame: the
// score's eight digits, leading noughts blank and the last always shown; then the energy bar, an
// arrow, a full column for every 32 energy, an empty column for every 32 of the most energy beyond, the column the
// energy ends in part filled over its empty one, the most energy's last column part drawn, and blanks after. Each
// step a glyph drawn into a column, or laid over what a column holds.

const DIGITS = 8
const DIGIT_PAIRS = 4
const SCORE_COLUMNS = 6 // the original's count for the score's columns, run past by its eight digits
const BAR_COLUMNS = 6 // and the bar's after its arrow
const BLANK = 0x13
const ARROW = 0x12
const EMPTY = 0x11
const FULL = 0x0d
const PART = 0x09 // the part-filled overlays: 9 and the units filled (one to three)
const END = 0x0d // the part-drawn last columns: 13 and the units drawn
const UNIT_SHIFT = 3 // energy in units of eight
const UNITS = 4 // four units a column
const MOST_DIGITS = 10 ** DIGITS

/** A step of the panel's layout: a glyph drawn into a column, or laid over it. */
export interface PanelStep {
  column: number
  glyph: number
  over: boolean
}

export class PanelLayout {
  /**
   * The steps for a score and the shown energy and its most: [{ column, glyph, over }], in order, `over` true for a
   * glyph laid over the column (see PanelPainter). The columns run on past the sixteenth for an energy far over its
   * most, as the original's do (into what its sprite table names next).
   */
  layout (score: number, energy: number, most: number): PanelStep[] {
    const steps: PanelStep[] = []
    let column = 0
    const draw = (glyph: number): void => { steps.push({ column, glyph, over: false }); column++ }
    const over = (glyph: number): void => { steps.push({ column: column - 1, glyph, over: true }) }

    const digits = String(Math.floor(score) % MOST_DIGITS).padStart(DIGITS, '0').split('').map(Number)
    let lead = BLANK
    let left = SCORE_COLUMNS
    for (let b = 0; b < DIGIT_PAIRS; b++) {
      const high = digits[b * 2]
      if (high === 0) draw(lead)
      else { lead = 0; draw(high) }
      left--
      const low = digits[b * 2 + 1]
      if (low === 0 && b < DIGIT_PAIRS - 1) draw(lead)
      else { lead = 0; draw(low) }
      left--
    }
    for (; left >= 0; left--) draw(EMPTY)

    left = BAR_COLUMNS
    draw(ARROW)
    let shown = PanelLayout.signed16(energy >> UNIT_SHIFT)
    let limit = PanelLayout.signed16(most >> UNIT_SHIFT)
    for (;;) {
      shown = PanelLayout.signed16(shown - UNITS)
      if (shown >= 0) {
        limit = PanelLayout.signed16(limit - UNITS)
        draw(FULL)
        left--
        continue
      }
      limit = PanelLayout.signed16(limit - UNITS)
      if (limit < 0) break
      draw(EMPTY)
      left--
      const rest = shown + UNITS
      if (rest > 0) over(PART + rest)
    }
    const end = limit + UNITS
    if (end !== 0) {
      draw(END + end)
      left--
      const rest = shown + UNITS
      if (rest > 0) over(PART + rest)
    }
    for (; left >= 0; left--) draw(BLANK)
    return steps
  }

  /** A number's low 16 bits as a signed 16-bit number, as the original counts the energy's columns. */
  static signed16 (v: number): number { return (v << 16) >> 16 }
}
