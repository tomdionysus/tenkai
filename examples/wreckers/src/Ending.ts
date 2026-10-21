// How a game ends (notes/frontend.md sections 4 and 5): the end sequence for the self-destruct and
// for a bulb that explodes, and the high score table (mode 11) that every ending comes to. Timed in
// 50 Hz frames; the original's loops are not frame locked (measured about 3.1 frames a pass for the end
// sequence and 3.2 for the table), so a pass here is 3 frames.
//
// Sound is the game's: `onEffect(id, channel)` (the game's GameSound refuses effects while a tune plays, as
// the driver does), `onStopMusic()`, `onTune(n)`.

import { Screen } from './Screen.ts'
import { PaletteFade, FrameClock } from '../../../index.ts'
import { Geometry } from '../common/Geometry.ts'
import { AmigaColour } from './AmigaColour.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { FrontendData } from '../common/types.ts'
import type { FrontendPictures } from './FrontendAssets.ts'

/** The options of an {@link Ending}. */
export interface EndingOptions {
  document: Document
  text?: 'bulb' | 'destruct'
  bulb?: number
  from?: CanvasImageSource | null
  onEffect?: (id: number, channel: number) => void
  onStopMusic?: () => void
}

/** Where the end sequence is. */
type EndingPhase = 'load' | 'fadeout' | 'prepare' | 'fadein' | 'loop' | 'after' | 'fadeend' | 'reload'

const PASS = 3
// Unpacking, measured in the emulator (its disk loads are instant; a real machine also reads the sectors):
// the end picture and frames (before the fade), the interior tiles again (after the end sequence's last fade),
// the table's set-up (the screens cleared, the table drawn)
const LOAD_END = 79
const RELOAD_TILES = 141

export class Ending {
  declare data: FrontendData['end']
  declare font: FrontendData['font']
  declare picture: IndexedSurface
  declare frames: IndexedSurface
  declare onEffect: (id: number, channel: number) => void
  declare onStopMusic: () => void
  declare palette: number[]
  declare black: number[]
  declare lines: number[][]
  declare screen: Screen
  declare clock: FrameClock
  declare done: boolean
  declare phase: EndingPhase
  declare wait: number
  declare fade: PaletteFade
  declare counter: number
  declare step: number
  declare line: number
  declare typed: number

  /**
   * @param assets the front end's pictures and data (src/FrontendAssets.ts): data, end, endFrames
   * @param options
   * @param options.document Where the screen's scratch canvas is made
   * @param options.text 'bulb' or 'destruct' (the self-destruct countdown ran out)
   * @param options.bulb the bulb that exploded, 0-3 (its word patched into the text)
   * @param options.from the game's screen (320 x 200) to fade out first; none: black
   * @param options.onEffect (id, channel)
   * @param options.onStopMusic
   */
  constructor (assets: FrontendPictures, options: EndingOptions) {
    this.data = assets.data.end
    this.font = assets.data.font
    this.picture = assets.end
    this.frames = assets.endFrames
    this.onEffect = options.onEffect || (() => {})
    this.onStopMusic = options.onStopMusic || (() => {})
    this.palette = AmigaColour.components(this.data.palette)
    this.black = AmigaColour.components(new Array(16).fill(0))
    // The three lines as glyph numbers, each wrapped at 30 characters, the bulb's word in
    const words = this.data.bulbWords
    this.lines = this.data.texts[options.text === 'bulb' ? 'bulb' : 'destruct'].map((t) => Ending.wrap(Ending.glyphs(t.replace('<n>', words[options.bulb || 0] || words[0]), this.font), 30))
    this.screen = new Screen(options.document)
    this.clock = new FrameClock(50)
    this.done = false
    this.screen.holdSnapshot(options.from)
    // The end picture unpacked (the game's screen still shown), then the fade to black (both palettes, 16 steps
    // of 4 frames) from it
    this.phase = 'load'
    this.wait = LOAD_END
    this.fade = new PaletteFade({ every: 4, speed: Geometry.fadeSpeed })
  }

  input (kind?: string): void {}

  update (dt: number): void {
    this.advance(this.clock.frames(dt))
  }

  advance (frames: number): void {
    for (let i = 0; i < frames && !this.done; i++) this.tick()
  }

  tick (): void {
    const s = this.screen
    switch (this.phase) {
      case 'load':
        if (--this.wait <= 0) this.phase = 'fadeout'
        break
      case 'fadeout':
        // The held picture of the game one level darker each step
        this.fade.tick()
        s.snapshotLevel = this.fade.level
        if (!this.fade.done) break
        // The picture into the back buffer, step 0 over it (the pass counter 0: the step moves on to 1 at once),
        // the palette black; two frames, then the fade in: 16 steps of 3 frames to the end palette
        s.holdSnapshot(null)
        s.setColours(this.black)
        this.counter = 0
        this.step = 0
        s.surface.blit(this.picture)
        this.animate()
        this.phase = 'prepare'
        this.wait = 2
        break
      case 'prepare':
        if (--this.wait > 0) break
        this.phase = 'fadein'
        this.fade = new PaletteFade({ from: this.black, to: this.palette, every: 3, speed: Geometry.fadeSpeed })
        break
      case 'fadein':
        if (this.fade.tick()) s.setColours(this.fade.colours)
        if (!this.fade.done) break
        // The music stopped, effect 1 on channel 0; the text from its first line (the line number 0)
        this.onStopMusic()
        this.onEffect(1, 0)
        this.line = 0
        this.typed = 0
        this.phase = 'loop'
        this.wait = 0
        break
      case 'loop':
        if (--this.wait > 0) break
        this.wait = PASS
        this.pass()
        break
      case 'after':
        // A busy wait (a countdown loop of 65536, about 5 frames), then the fade to black
        if (--this.wait > 0) break
        this.phase = 'fadeend'
        this.fade = new PaletteFade({ from: s.colours, to: this.black, every: 4, speed: Geometry.fadeSpeed })
        break
      case 'fadeend':
        if (this.fade.tick()) s.setColours(this.fade.colours)
        if (!this.fade.done) break
        this.phase = 'reload'
        this.wait = RELOAD_TILES
        break
      case 'reload':
        if (--this.wait <= 0) this.done = true
        break
    }
  }

  // One pass of the end sequence's loop: the pass counter, the picture redrawn, the text;
  // when the text is over the loop ends, else the animation step
  pass (): void {
    this.counter = (this.counter + 1) & 0xffff
    this.screen.surface.blit(this.picture)
    if (!this.text()) {
      this.phase = 'after'
      this.wait = 5
      return
    }
    this.animate()
  }

  // The typing counter counts 1..47 then 0 and the next line: each line 48 passes; typed one character a pass,
  // the cursor (glyph $26) after it; after the third line, done
  text (): boolean {
    let c = this.typed + 1
    if (c === 48) {
      c = 0
      this.line++
    }
    this.typed = c
    if (this.line >= 3) {
      this.typed = 0
      return false
    }
    // C + 1 glyphs from the top left in colour 13; at the end of the text the cursor blinks (bit 2
    // of the pass counter), before it it is steady
    const p = this.screen.surface
    // A glyph's ink in colour 13 (a glyph the cleaned font has emptied draws nothing)
    const ink = (g: number, x: number, y: number): void => {
      const rows = this.font.glyphs[g]
      if (rows) p.bits(rows, x, y, 13)
    }
    const buf = this.lines[this.line]
    let x = 0
    let y = 0
    let n = c
    for (let i = 0; ; i++) {
      const g = buf[i]
      if (g === undefined) {
        if (this.counter & 4) ink(0x26, x, y)
        break
      }
      if (g === 0x48) {
        y += 10
        x = 0
        continue
      }
      ink(g, x, y)
      x += 8
      if (--n < 0) {
        ink(0x26, x, y)
        break
      }
    }
    return true
  }

  // The current step of the 37 in the step table; it moves on after passes where the pass counter is even
  // (a frame step lasts 2 passes, a palette step, which clears the counter, 1)
  animate (): void {
    if (this.step >= 37) return
    const s = this.screen
    const rec = this.data.steps[this.step]
    let frame = this.step
    let at = rec
    if (rec[0] === -2) {
      frame = rec[1]
      at = this.data.steps[frame]
    }
    if (rec[0] === -1) {
      // All 16 colours of both palettes one colour (0x884 with the explosion on all four channels), or 0: the
      // end palette back
      const c = rec[1]
      if (c === 0) {
        s.setColours(this.palette)
      } else {
        if (c === 0x884) for (let ch = 0; ch < 4; ch++) this.onEffect(0x0e, ch)
        s.setColours(AmigaColour.components(new Array(16).fill(c)))
      }
      this.counter = 0
    } else {
      if (this.step === 15) this.onEffect(0x0e, 0)
      // After a flash (colours 0 and 1 not those of the end palette) the palette comes back
      if (s.colours.slice(0, 6).some((v, i) => v !== this.palette[i])) s.setColours(this.palette)
      // Drawn (w >> 4) words wide at (x & 0x1F0) + 16, y; colour 0 transparent
      const f = this.data.frames[frame]
      s.surface.blit(this.frames, { sx: 0, sy: f.y, w: f.w, h: f.h, dx: (at[1] & 0x1f0) + 16, dy: at[2], key: 0 })
    }
    if (!(this.counter & 1)) this.step++
  }

  draw (context: CanvasRenderingContext2D): void {
    this.screen.draw(context)
  }

  /** A text as the large font's glyph numbers (through the font's character table). */
  static glyphs (text: string, font: FrontendData['font']): number[] {
    return Array.from(text, (ch) => font.ascii[ch.charCodeAt(0) & 0x7f] ?? 0x24)
  }

  /** From `width` on, the space at or before every `width`-th place becomes a new line ($48). */
  static wrap (buf: number[], width: number): number[] {
    const out = buf.slice()
    let p = width
    while (p < out.length) {
      while (p > 0 && out[p] !== 0x24) p--
      out[p] = 0x48
      p += width
    }
    return out
  }
}
