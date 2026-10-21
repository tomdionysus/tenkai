// A player's screen as the original's drawing leaves it, for the clients: what stays on it (letters printed or drawn
// by things, pictures stamped, the last picture of a thing gone from a screen off the deck), the letters' colour and
// wave tables, and the colour bars' lines. Right after each pass of the things the player sees comes the drawing
// pass (as the original's follows its objects' pass, before anything else is printed): the letters under the last
// pass's sprites are rubbed out, letters and strings drawn by things are kept, the colour bars laid. What stays is
// marked at the frame's end, in the order it was drawn (the screen is shown then), on a deck at the next frame's end
// (the stick is read between a deck's drawing and its showing); and whatever has gone from a screen leaves its last
// picture behind (nothing off the deck restores it, as the original's backdrop does there).

import { ScreenRecord } from '../../common/ScreenRecord.ts'
import type { Rect } from '../../common/ScreenRecord.ts'
import type { TextCursor, PrintedLetter } from '../../common/TextCursor.ts'
import type { FrameSize } from '../../common/GameData.ts'
import type { GameTables } from '../../common/GameTables.ts'
import type { Fonts } from '../../common/Fonts.ts'
import type { Placed } from '../../common/Placed.ts'
import type { BarFrame } from '../../common/BarFrame.ts'
import type { ClipBox } from '../../common/ClipBox.ts'
import type { Table } from '../../common/Table.ts'
import type { BarLine, DisplaySnapshot, LetterEntry, Picture, PixelBlock } from '../../common/types.ts'
import type { Thing } from './Thing.ts'
import type { Things } from './Things.ts'
import type { ViewLine } from './types.ts'

// The ways of drawing: sprites (which rub out letters under them), a letter, a string, colour bars (colour 2 or 3)
const SPRITES = [0x04, 0x18, 0x28, 0x3c, 0x40]
const DOUBLE = 0x18
const SHADOWED = 0x40
const SHADOW_REACH = 8
const LETTER = 0x24
const STRING = 0x48
const BARS = 0x08
const BARS_OTHER = 0x0c
const LINES = 256
const LINE_SET = 0x8000 // a bar line's colour: set
const FULL = 255
const STAMP = 0x04 // a picture stamped: drawn as a sprite, within the whole screen
const SCREEN_WIDTH = 320
const SCREEN_HEIGHT = 200

/** A thing that prints a string as it is drawn. */
interface Printer extends Thing {
  text: string
}

export class Display {
  declare text: TextCursor
  declare frames: FrameSize[]
  declare fonts: Fonts
  declare barFrames: Placed<BarFrame>
  declare barTable: Table
  declare clips: Placed<ClipBox>
  declare inks: Map<string, number>
  declare waves: Map<string, number>
  declare shown: [Thing, Picture][]
  declare barLines: [number[], number[]] | null
  declare marks: (() => void)[]
  declare held: (() => void)[]
  declare record: ScreenRecord
  declare lastDrawn: Map<Thing, Picture>

  /**
   * @param options
   * @param options.text the player's text cursor (its letters come here)
   * @param options.frames the frame table's sizes and offsets: { dx, dy, width, height }
   * @param options.tables the bars' frames and the clip boxes
   * @param options.fonts the fonts (a letter's height)
   */
  constructor ({ text, frames, tables, fonts }: { text: TextCursor, frames: FrameSize[], tables: GameTables, fonts: Fonts }) {
    this.text = text
    this.frames = frames
    this.fonts = fonts
    this.barFrames = tables.barFrames
    this.barTable = tables.table('barFrames')
    this.clips = tables.clips
    this.inks = new Map()
    this.waves = new Map()
    /** What the last drawing pass drew, [thing, picture] in drawing order: the screen shows it until the next. */
    this.shown = []
    this.barLines = null
    this.marks = []
    // A deck's marks held to the next frame's end
    this.held = []
    this.reset()
  }

  /** A new screen: nothing kept on it (what was drawn this frame is still marked at its end). */
  reset (): void {
    this.record = new ScreenRecord()
    this.lastDrawn = new Map()
  }

  /** A letter printed, or drawn by a thing: it stays. */
  letter (l: PrintedLetter): void {
    const entry = this.entry(l)
    const height = this.fonts.of(l.font).height
    this.marks.push(() => this.record.letter(entry, height))
  }

  /** A picture drawn straight onto the screen: it stays. */
  picture (entry: Picture): void {
    this.marks.push(() => this.record.picture(entry))
  }

  /** A frame-table picture drawn straight onto the whole screen at (x, y): it stays. */
  stamp (frame: number, x: number, y: number): void {
    this.picture([STAMP, frame & 0xffff, (x << 16) >> 16, (y << 16) >> 16, 0, 0, 0, SCREEN_HEIGHT, 0, SCREEN_WIDTH, 0, 0, 0])
  }

  /** What the screen shows copied to stay (the original's copy into its backdrop), as the frame ends. */
  backdrop (): void {
    this.marks.push(() => { for (const [, e] of this.shown) this.record.picture(e) })
  }

  /** A block of pixels drawn onto the screen, { x, y, width, height, hex }: it stays. */
  pixels (block: PixelBlock): void {
    this.marks.push(() => this.record.pixels(block))
  }

  /** The drawing pass after a pass of `things`, on a view (`{ y }`, its top line; none for a screen). */
  pass (things: Things, view: ViewLine | null): void {
    this.marks.push(() => this.record.restore())
    this.barLines = [new Array(LINES).fill(0), new Array(LINES).fill(0)]
    this.shown = []
    for (const t of things.drawn()) {
      const e = t.picture(view)
      if (!e) continue
      this.shown.push([t, e])
      this.draw(t, e)
    }
  }

  /** The pictures the screen shows: the last pass's. */
  pictures (): Picture[] {
    return this.shown.map(([, e]) => e)
  }

  /**
   * The frame's end: what the last pass did not draw (off the deck) leaves its last picture. A frame the deck was
   * drawn in (`held`) has its marks held to the next frame's end.
   */
  frame (onDeck: boolean, held = onDeck): void {
    const due = held ? this.held : this.held.concat(this.marks)
    this.held = held ? this.marks : []
    this.marks = []
    for (const mark of due) mark()
    const now = new Map(this.shown)
    if (!onDeck) for (const [t, e] of this.lastDrawn) if (!now.has(t)) this.record.picture(e)
    this.lastDrawn = now
  }

  draw (t: Thing, e: Picture): void {
    const draw = e[0]
    if (SPRITES.includes(draw)) this.covered(e)
    switch (draw) {
      case LETTER: this.text.quietly(() => this.drawLetter(t, e)); break
      // A thing drawn as a string names its text
      case STRING: this.text.quietly(() => this.text.print((t as Printer).text)); break
      case BARS: case BARS_OTHER: this.bars(t, e); break
      default:
    }
  }

  // A letter a thing draws: its code its frame base, its ink its frame step
  drawLetter (t: Thing, e: Picture): void {
    const c = this.text
    c.code = t.frameBase
    c.x = e[2]
    c.y = e[3]
    c.ink(t.frameStep)
    c.glyph()
  }

  // What a sprite covers, rubbing out the letters under it as the next pass is drawn
  covered ([draw, frame, x, y, , , , , , , offset]: Picture): void {
    const f = this.frames[frame]
    if (!f) return
    const left = x + f.dx + Math.min(0, draw === DOUBLE ? offset : 0)
    const width = f.width + (draw === DOUBLE ? Math.abs(offset) : 0) + (draw === SHADOWED ? SHADOW_REACH : 0)
    const rect: Rect = [left, y + f.dy, width, f.height + (draw === SHADOWED ? SHADOW_REACH : 0)]
    this.marks.push(() => this.record.covered(rect))
  }

  /**
   * Colour bars: a frame of colours (from the bars' frame table, by the thing's frame base), one a line down from its
   * place and the frame's offset, starting at its step's colour and round, for its offset in lines, within its clip;
   * the bars set colour 2 (drawn as 8) or 3 (drawn as 0xc) on their lines.
   */
  bars (t: Thing, e: Picture): void {
    const s16 = (v: number): number => (v << 16) >> 16
    const frame = this.barFrames.of(this.barTable.entry(s16(t.frameBase * 4) >> 2))
    const last = frame.last
    let y = s16(e[3] + frame.down)
    let k = t.frameStep
    let lines = s16(t.offset)
    const clip = t.clip || this.clips.of(Display.SCREEN_CLIP)
    let index = 0
    for (let i = 0; i < k; i++) {
      index++
      if (index > last) index = 0
    }
    if (y < clip.barTop) {
      let skip = s16(clip.barTop - y)
      if (skip >= lines) return
      for (; skip > 0; skip--) {
        y++
        index++
        lines--
        k++
        if (s16(k) > s16(last)) {
          k = 0
          index = 0
        }
      }
    } else {
      const room = s16(clip.bottom - y)
      if (room < 0) return
      if (room < lines) lines = room
    }
    k = s16(k)
    while (k > s16(last)) k = s16(k - last)
    // The lines are made by the pass that draws the bars
    const list = (this.barLines as [number[], number[]])[e[0] === BARS ? 0 : 1]
    for (let n = 0; n <= lines; n++) {
      const line = y + n
      if (line >= 0 && line < LINES) list[line] = frame.colours[index] | LINE_SET
      index++
      k++
      if (k > s16(last)) {
        k = 0
        index = 0
      }
    }
  }

  /** The clip box things are drawn in when they have none of their own. */
  static get SCREEN_CLIP (): number { return 0x12e8 }

  /** The colour bars' lines at a fade level: [line, colour 2, colour 3] where either is set (12-bit RGB as hex). */
  bars12 (level: number): BarLine[] {
    if (!this.barLines) return []
    const rgb = (w: number): string | null => {
      if (!w) return null
      const scale = (v: number): string => Math.round((v * level) / FULL).toString(16)
      return scale((w >> 8) & 15) + scale((w >> 4) & 15) + scale(w & 15)
    }
    const out: BarLine[] = []
    const [two, three] = this.barLines
    for (let i = 0; i < LINES; i++) if (two[i] || three[i]) out.push([i, rgb(two[i]), rgb(three[i])])
    return out
  }

  /** What the clients redraw each frame: the record, and the letters' ink and wave tables it names. */
  snapshot (level: number): DisplaySnapshot {
    return {
      record: this.record.list(),
      inks: [...this.inks.keys()],
      waves: [...this.waves.keys()].map((k) => k.split(',').map(Number)),
      bars: this.bars12(level)
    }
  }

  // A letter as the clients take it: [code, x, y, font, ink, waves], the ink and waves numbers into the tables sent
  // alongside (they repeat a great deal)
  entry ({ code, x, y, font, ink, waves }: PrintedLetter): LetterEntry {
    const id = (table: Map<string, number>, value: string | number[] | null): number => {
      if (value === null) return -1
      const key = typeof value === 'string' ? value : value.join(',')
      if (!table.has(key)) table.set(key, table.size)
      return table.get(key) as number
    }
    return [code, x, y, font, id(this.inks, ink), id(this.waves, waves)]
  }
}
