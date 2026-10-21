// The original's text cursor, running its texts' control codes (see TextReader): the position, the margin, the
// spacing and leading, the font (by name), whether letters take their own widths, the colours a font's rows are
// drawn in and the wave offsets they are drawn at. Printing a letter moves the cursor on by the letter's width (or the font's fixed
// width) and the spacing; the letter itself is the clients' to draw, reported through `letter`. The numbers are 16
// bits and wrap, as the original keeps them; the texts, strings, fonts and inks are the original's data, by name.

import { Font } from './Font.ts'
import type { Fonts } from './Fonts.ts'
import type { Inks } from './Inks.ts'
import type { Texts } from './Texts.ts'
import type { TextOp, TextReader } from './TextReader.ts'
import type { TextCursorField, TextCursorTable, TextCursorValues } from './types.ts'

const SIXTEEN_BIT = ['x', 'y', 'spacing', 'leading', 'margin', 'code', 'proportional'] as const satisfies readonly TextCursorField[]
const TABLES = ['colours', 'waveDown', 'waveAcross', 'waves'] as const satisfies readonly TextCursorTable[]
// The most rows a font has: the colour and wave tables' size
const ROWS = 26
const SCREEN_HEIGHT = 0xc8
const INK_ROW = 16 // the colours a font row takes

// The slant across a font's rows: half a step, and the step from one row to the next
const HALF_SLANT = 0x140
const SLANT = 0x280
const REPEAT_ALL = 0x10000 // a repeat count of 0: as many as 16 bits count

/** A letter printed: its code and place, its font, its ink's colour tables (hex), its rows' waves, whether drawn. */
export interface PrintedLetter {
  code: number
  x: number
  y: number
  font: string | null
  ink: string
  waves: number[] | null
  drawn: boolean
}

/** The options of a {@link TextCursor}. */
export interface TextCursorOptions {
  texts: Texts
  reader: TextReader
  fonts: Fonts
  inks: Inks
  state?: Partial<TextCursorValues>
  letter?: (letter: PrintedLetter) => void
}

/** The 16-bit numbers (each kept in its `_` field). */
export interface TextCursor extends Record<TextCursorField, number>, Record<`_${TextCursorField}`, number> {}

export class TextCursor {
  declare reader: TextReader
  declare fonts: Fonts
  declare inks: Inks
  declare texts: Texts
  declare letter: (letter: PrintedLetter) => void
  declare quiet: boolean
  declare saved: number
  declare font: string | null
  declare colours: Uint8Array
  declare waveDown: Uint16Array
  declare waveAcross: Uint16Array
  declare waves: Uint16Array

  /**
   * @param options
   * @param options.fonts the original's fonts
   * @param options.inks the original's inks
   * @param options.texts the texts printed (and the strings)
   * @param options.reader the texts' decoder
   * @param options.state where the cursor stands (see `values`)
   * @param options.letter called for each letter printed, { code, x, y, font, ink, waves, drawn }: the ink
   *   its colour tables (hex, 16 colours a row of the font), the waves its rows' offsets across (null when none), drawn
   *   true for a letter an object draws (each frame) rather than one printed once
   */
  constructor ({ texts, reader, fonts, inks, state = {}, letter = () => {} }: TextCursorOptions) {
    this.reader = reader
    this.fonts = fonts
    this.inks = inks
    this.texts = texts
    this.letter = letter
    this.quiet = false
    for (const k of SIXTEEN_BIT) this[`_${k}` as const] = 0
    this.saved = 0
    this.font = null
    this.colours = new Uint8Array(ROWS * INK_ROW)
    this.waveDown = new Uint16Array(ROWS)
    this.waveAcross = new Uint16Array(ROWS)
    this.waves = new Uint16Array(ROWS)
    this.reset(state)
  }

  static get SIXTEEN_BIT (): readonly TextCursorField[] { return SIXTEEN_BIT }
  static get ROWS (): number { return ROWS }

  /** Sets the fields given. */
  reset (state: Partial<TextCursorValues>): void {
    // Any field may be given: the tables' contents are copied in, the rest set
    const fields = this as unknown as Record<string, unknown>
    for (const [k, v] of Object.entries(state)) {
      const now = fields[k]
      if (now instanceof Uint8Array || now instanceof Uint16Array) now.set(v as number[])
      else fields[k] = v
    }
  }

  /** Every field, as the census compares them. */
  values (): TextCursorValues {
    const out: Partial<TextCursorValues> = { saved: this.saved, font: this.font }
    for (const k of SIXTEEN_BIT) out[k] = this[k]
    for (const k of TABLES) out[k] = Array.from(this[k])
    return out as TextCursorValues
  }

  get signedX (): number { return (this.x << 16) >> 16 }
  get signedY (): number { return (this.y << 16) >> 16 }

  /** The current font, decoded. */
  fontRecord (): Font { return this.fonts.of(this.font) }
  height (): number { return this.fontRecord().height }

  /** Prints a text by name (a code 0 ends it); returns where in it it ended. */
  print (name: string): number {
    const { instructions, end } = this.reader.read(this.texts.source(name), 0)
    for (const { op, values } of instructions) this.run(op, values)
    return end
  }

  /** Text drawn by objects (the drawing pass's): their letters reported as drawn, not printed. */
  quietly (work: () => void): void {
    this.quiet = true
    try { work() } finally { this.quiet = false }
  }

  // The colour tables the letter is drawn in, as hex: 16 colours a row of the font
  inkNow (): string {
    const rows = this.height()
    let out = ''
    for (let i = 0; i < rows * INK_ROW; i++) out += this.colours[i].toString(16).padStart(2, '0')
    return out
  }

  // The rows' offsets across (the wave tables summed), or null when all are nought
  wavesNow (): number[] | null {
    const rows = this.height()
    const out: number[] = []
    let any = false
    for (let i = 0; i < rows; i++) {
      const v = (this.waves[i] << 16) >> 16
      if (v) any = true
      out.push(v)
    }
    return any ? out : null
  }

  /** Prints the current code's letter and moves the cursor on. */
  glyph (): void {
    const font = this.fontRecord()
    const c = (this.code << 16) >> 16
    const glyph = font.glyph(c)
    if (!glyph) return
    const width = this.proportional === 0 ? font.width : glyph.width
    this.letter({ code: c, x: this.signedX + glyph.x, y: this.signedY, font: this.font, ink: this.inkNow(), waves: this.wavesNow(), drawn: this.quiet })
    this.x = this.x + width + this.spacing
  }

  /** Runs one of a text's instructions. */
  run (op: TextOp, [a, b]: number[]): void {
    switch (op) {
      case 'letter': this.code = a; this.glyph(); break
      case 'setX': this.x = a; break
      case 'setY': if (a < SCREEN_HEIGHT) this.y = a; break
      case 'setPlace': this.x = a; if (b < SCREEN_HEIGHT) this.y = b; break
      case 'moveX': this.x = this.x + a; break
      case 'moveY': this.y = this.y + a; break
      case 'move': this.x = this.x + a; this.y = this.y + b; break
      case 'string': this.print(this.texts.string(a)); break
      case 'newLine': this.newLine(); break
      case 'flatAcross': this.wave(this.waveAcross, () => 0); break
      case 'slantAcross': { let v = ((this.height() - 1) * HALF_SLANT) & 0xffff; this.wave(this.waveAcross, () => { const r = v; v = (v - SLANT) & 0xffff; return r }); break }
      case 'flatDown': this.wave(this.waveDown, () => 0); break
      case 'slantDown': { let v = (this.height() - 1) >>> 1; this.wave(this.waveDown, () => { const r = v; v = (v - 1) & 0xffff; return r }); break }
      case 'spacing': this.spacing = a; break
      case 'leading': this.leading = a; break
      case 'font': this.select(a); break
      case 'margin': this.margin = a; break
      case 'repeat': for (let i = 0; i < (a || REPEAT_ALL); i++) this.glyph(); break
      case 'slantUp': { let v = (~((this.height() - 1) >>> 1)) & 0xffff; this.wave(this.waveDown, () => { const r = v; v = (v + 1) & 0xffff; return r }); break }
      case 'ink': this.ink(a); break
      case 'save': this.saved = ((this.x << 16) | this.y) >>> 0; break
      case 'restore': this.x = this.saved >>> 16; this.y = this.saved; break
      case 'fixed': this.proportional = 0; break
      case 'proportional': this.proportional = 1; break
      default: break
    }
  }

  newLine (): void {
    this.x = this.margin
    const step = (this.height() + this.leading + this.y) & 0xffff
    if (((step + this.height()) & 0xffff) < SCREEN_HEIGHT) this.y = step
  }

  // A wave table filled, one number a font row, then the rows' offsets summed into the table the drawing uses
  wave (table: Uint16Array, next: () => number): void {
    const rows = this.height()
    for (let i = 0; i < rows; i++) table[i] = next()
    for (let i = 0; i < rows; i++) this.waves[i] = this.waveDown[i] + this.waveAcross[i]
  }

  // A font chosen by the 32-bit number of its name's codes, as a text gives it
  select (number: number): void {
    const font = this.fonts.named(Font.nameOf(number))
    if (!font) return
    this.font = font.name
    this.wave(this.waveDown, () => 0)
    this.wave(this.waveAcross, () => 0)
    this.proportional = 1
  }

  ink (name: number): void {
    const ink = this.inks.named(name)
    if (!ink) return
    const rows = this.height()
    for (let i = 0; i < rows; i++) this.colours.set(ink.row(i), i * INK_ROW)
  }

  // The numbers wrap at 16 bits
  static {
    for (const k of SIXTEEN_BIT) {
      Object.defineProperty(TextCursor.prototype, k, {
        get (this: TextCursor): number { return this[`_${k}` as const] },
        set (this: TextCursor, v: number) { this[`_${k}` as const] = v & 0xffff }
      })
    }
  }
}
