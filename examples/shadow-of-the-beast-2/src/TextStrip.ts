import type { IndexedFont, IndexedSurface } from '../../../index.ts'

/** Where the strip's message is in showing it. */
export type TextState = 'hidden' | 'fading in' | 'shown' | 'fading out'

/**
 * The text strip under the playfields: a message of up to two lines of capitals, shown by fading in (its colours by
 * line sliding in from black, two places a step), held, then faded out the same way. Each line of the glyphs takes
 * its own colour from a run of colours; the place the run starts at slides along it to fade.
 */
export class TextStrip {
  /** Places the colours slide each step of a fade */
  static readonly FADE_STEP = 1
  /** Where the colours start when the message is faded out (all black) */
  static readonly FADED = 11
  /** Steps a message is held */
  static readonly HOLD = 250

  declare font: IndexedFont
  declare colours: number[]
  declare rows: number[]
  declare left: number
  declare lines: string[]
  declare state: TextState
  /** Where the line colours start in `colours` */
  declare offset: number
  /** Steps left to hold */
  declare hold: number

  constructor ({ font, colours, rows, left }: { font: IndexedFont, colours: number[], rows: number[], left: number }) {
    this.font = font
    this.colours = colours
    this.rows = rows
    this.left = left
    this.lines = []
    this.state = 'hidden'
    this.offset = TextStrip.FADED
    this.hold = 0
  }

  /** Show a message, its lines in turn, from the strip's first column. */
  show (lines: string[]): void {
    this.lines = lines.slice(0, this.rows.length)
    this.state = 'fading in'
    this.hold = TextStrip.HOLD
  }

  /** One step: fade in, hold, fade out. */
  update (): void {
    if (this.state === 'fading in') {
      if (this.offset === 0) this.state = 'shown'
      else this.offset -= TextStrip.FADE_STEP
    } else if (this.state === 'shown') {
      if (--this.hold <= 0) this.state = 'fading out'
    } else if (this.state === 'fading out') {
      if (this.offset === TextStrip.FADED) this.state = 'hidden'
      else this.offset += TextStrip.FADE_STEP
    }
  }

  /** The colour of each line of the glyphs now. */
  lineColours (height: number): number[] {
    return Array.from({ length: height }, (_, k) => this.colours[this.offset + k] ?? 0)
  }

  draw (frame: IndexedSurface, colour: number): void {
    this.lines.forEach((line, i) => this.font.draw(frame, line, this.left, this.rows[i], { colours: { 1: colour } }))
  }
}
