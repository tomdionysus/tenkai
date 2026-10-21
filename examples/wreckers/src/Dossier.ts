// The officer dossier (mode 9; notes/officers.md 2.4), opened by the '?' under a portrait on the commander
// screen: the screen cleared, the officer's portrait, his texts typed out (the dossier's text list, through
// hinf_txt), his saved stats as bars, a frame in his colour (drawn from the frame's line list), and the select
// and '?' icons. One pass of
// the original's main loop (about every 6 frames) types one more character.
//
// Everything is drawn into a picture of palette numbers, as the original's back buffer; only draw() needs a
// canvas, so the dossier runs headless for its check against the emulator (tools/dossier.py).

import { IndexedSurface, IndexedScene, Palette } from '../../../index.ts'
import type { Pixels, Rectangle } from '../../../index.ts'
import type { DossierData, MessagesData } from '../common/types.ts'
import type { StatBars } from './StatBars.ts'
import type { OutsideClear } from './OutsideClear.ts'

/** An opaque picture of palette numbers, its pixels a plain array. */
export interface PlainPicture {
  width: number
  height: number
  pixels: number[]
}

/** The dossier's buttons: select (wake this officer) and back (the '?' again). */
export interface DossierButtons {
  select: Rectangle
  back: Rectangle
}

// The typing counter: 120 when the dossier opens, up 1 a pass to 14336 at most. A pass draws counter + 1
// glyphs over the whole list ('#' starts a line 10 down and is not counted), then the block cursor where they end,
// in the colour of the text it follows
const TYPING_START = 0x78
const TYPING_LIMIT = 0x3800
// The large font's glyph codes: digits, letters, space, '.', the block, apostrophe, underscore, '?'
const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .\x7f\'_?'
const CURSOR = 0x26
// The bars, at x 176 on lines 92, 102 and 112
const BARS_X = 176
const BARS_Y = [92, 102, 112]
// After the lines, the dossier clears the ends of the two horizontals (lines 3 and 199) outside the verticals
const TRIMS: [number, number][] = [[0, 7], [314, 320]]
const TRIM_LINES = [3, 199]
// The icons' hotspots: officer 2's pair on the commander screen, acting for the officer shown
const SELECT = [244, 260]
const QUERY = [276, 292]
const BUTTONS_Y = [176, 192]
const WIDTH = 320
const HEIGHT = 200
// Palette B from this line down (the copper's split)
const SPLIT = 135

export class Dossier {
  declare document?: Document
  declare outside: OutsideClear | null | undefined
  declare data: DossierData
  declare texts: string[]
  declare words: string[]
  declare statBars: StatBars
  declare officer: number | null
  declare rank: number
  declare stats: number[]
  declare counter: number
  declare surface: IndexedSurface
  declare pixels: Pixels
  declare scene: IndexedScene | null
  declare canvas?: HTMLCanvasElement

  /**
   * @param data data/dossier.json (tools/dossier_assets.py): layouts (per officer: text, colour, x, y),
   *   lines, colours (each officer's frame colour), portraits, glyphs, icons, palette and paletteB (CSS colours)
   * @param messages data/messages.json (text, words)
   * @param statBars The bars' shown lengths, shared with the information screen
   * @param outside Makes the black outside the frame transparent when drawn (optional)
   * @param document Where the drawn picture's canvas is made (optional: for a dossier that draws)
   */
  constructor (data: DossierData, messages: MessagesData, statBars: StatBars, outside?: OutsideClear | null, document?: Document) {
    this.document = document
    this.outside = outside
    this.data = data
    this.texts = messages.text
    this.words = messages.words
    this.statBars = statBars
    this.officer = null
    this.rank = 0
    this.stats = [0, 0, 0]
    this.counter = 0
    this.surface = new IndexedSurface({ width: WIDTH, height: HEIGHT })
    this.pixels = this.surface.pixels
    this.scene = null
  }

  get showing (): boolean { return this.officer !== null }

  /** Show officer k (0-2), of rank 0-7, with his saved stats (health, stamina, morale). */
  open (officer: number, rank: number, stats: number[]): void {
    this.officer = officer
    this.rank = rank
    this.stats = stats
    this.counter = TYPING_START
  }

  close (): void {
    this.officer = null
  }

  /**
   * The dossier's buttons, in the original's pointer coordinates: `{ select, back }` (wake this officer; the '?'
   * again, the commander screen), rectangles ([left, top, right, bottom]).
   */
  buttons (): DossierButtons {
    return { select: [SELECT[0], BUTTONS_Y[0], SELECT[1], BUTTONS_Y[1]], back: [QUERY[0], BUTTONS_Y[0], QUERY[1], BUTTONS_Y[1]] }
  }

  // Text n with its words: the officer's name (word 48) and rank (word 51) as the original patches them
  text (n: number): string {
    return (this.texts[n] || '').replace(/\{(\d+)\}/g, (m, w: string) => {
      const k = Number(w)
      if (k === 48) return this.words[48 + Number(this.officer)]
      if (k === 51) return this.words[51 + this.rank]
      return this.words[k] || ''
    })
  }

  /** One pass of the main loop: the counter up, then the picture drawn again. */
  pass (): void {
    this.counter = Math.min(TYPING_LIMIT, this.counter + 1)
    const k = this.officer
    if (k === null) return
    this.surface.clear()
    const portrait = this.data.portraits[k]
    this.blit(portrait, portrait.x, portrait.y)
    this.type(k)
    this.statBars.draw(this.stats, BARS_X, BARS_Y, (x, y, c) => this.set(x, y, c))
    for (const l of this.data.lines) {
      const c = l.colour & 0x80 ? this.data.colours[k] : l.colour
      this.surface.line(l.x, l.y, l.length, c, l.vertical)
    }
    for (const y of TRIM_LINES) for (const [x0, x1] of TRIMS) this.surface.line(x0, y, x1 - x0, 0)
    for (const i of this.data.icons) this.blit({ width: 16, height: 16, pixels: i.pixels }, i.x, i.y)
  }

  set (x: number, y: number, c: number): void {
    this.surface.set(x, y, c)
  }

  // An opaque picture of palette numbers ({ width, height, pixels }, the pixels a plain array)
  blit (picture: PlainPicture, x0: number, y0: number): void {
    const { width, height } = picture
    this.surface.blit(new IndexedSurface({ width, height, pixels: Uint8Array.from(picture.pixels) }), { dx: x0, dy: y0 })
  }

  // A glyph, ink only (the large font's routine keeps the pixels under its background)
  glyph (code: number, x0: number, y0: number, colour: number): void {
    const rows = this.data.glyphs[code]
    if (rows) this.surface.bits(rows, x0, y0, colour)
  }

  // hinf_txt: the list typed out to counter + 1 glyphs, then the cursor
  type (k: number): void {
    let left = this.counter + 1
    let x = 0
    let y = 0
    let colour = 0
    for (const e of this.data.layouts[k]) {
      if (left <= 0) break
      x = e.x
      y = e.y
      colour = e.colour & 15
      for (const ch of this.text(e.text)) {
        if (ch === '#') {
          x = e.x
          y += 10
          continue
        }
        if (left <= 0) break
        const code = GLYPHS.indexOf(ch)
        this.glyph(code < 0 ? GLYPHS.indexOf(' ') : code, x, y, colour)
        x += 8
        left--
      }
    }
    this.glyph(CURSOR, x, y, colour)
  }

  /** Draw the picture (320 by 200, the original's pixels; palette B below line 135). */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.scene) {
      this.scene = new IndexedScene({
        surface: this.surface,
        palette: Palette.fromCSS(this.data.palette),
        regions: [{ from: SPLIT, palette: Palette.fromCSS(this.data.paletteB) }]
      })
    }
    // The picture through its palettes, the black outside its frame transparent (the HUD shows round it)
    const image = this.scene.render()
    if (this.outside) this.outside.pixels(image.data, WIDTH, HEIGHT)
    if (!this.canvas) {
      // (a dossier that draws is given its document)
      this.canvas = (this.document as Document).createElement('canvas')
      this.canvas.width = WIDTH
      this.canvas.height = HEIGHT
    }
    const g = this.canvas.getContext('2d')
    if (g) g.putImageData(image, 0, 0)
    context.drawImage(this.canvas, 0, 0)
  }
}
