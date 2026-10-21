// The title sequence: the title program (listings/title.asm; notes/frontend.md section 1), which
// in the original shows the title picture and the credits while it loads the game. Timed in 50 Hz frames:
//
//   1. the title picture fades in from black (the title's fade: 81 frames);
//   2. the loads of the music, the station picture and the main program (no loading here: `loading` frames,
//      the tune starting at their start, as the original starts it as soon as it is loaded);
//   3. the animated title until a key, fire or a click: one pass every 2 frames (the original's loop
//      has no frame lock; measured about 2 frames a pass): the WRECKERS logo wiped in at the left, then its
//      shading animated, and the credits strip scrolling up through the column x 32-159;
//   4. the credits: fade to black (81), the station picture unpacked (47) and faded in (81), five
//      pages typed at the top left (4 frames a character, held 60 passes of 2 frames, erased at 2 frames a
//      character); a key, fire or a click erases the page and ends them;
//   5. the music fades (the driver's fade) and 201 frames later (the loader's wait) the title is done; in the
//      remake both take about as long as a fade (MUSIC_FADE, MUSIC_WAIT), so a press is not locked out for long.
//
// The tune is played by the game: `onMusic('play')`, `onMusic('fade', seconds)`, `onMusic('stop')`.

import { Screen } from './Screen.ts'
import { PaletteFade, FrameClock } from '../../../index.ts'
import { Geometry } from '../common/Geometry.ts'
import { AmigaColour } from './AmigaColour.ts'
import type { FrontendData } from '../common/types.ts'
import type { FrontendPictures } from './FrontendAssets.ts'

/** What the title asks of the music: 'play', 'fade' (over `seconds`), 'stop'. */
export type TitleMusic = (action: 'play' | 'fade' | 'stop', seconds?: number) => void

/** The options of a {@link Title}. */
export interface TitleOptions {
  document: Document
  onMusic?: TitleMusic
  loading?: number
}

/** Where the title sequence is. */
type TitlePhase = 'fadein' | 'loading' | 'anim' | 'credits-out' | 'unpack' | 'credits-in' | 'credits' | 'music'

/** The title's palettes as the original's 4-bit levels. */
interface TitleColours {
  black: number[]
  title: number[]
  station: number[]
}
// A pass of the animated title, and of the credits: frames (notes/frontend.md 1.3, 1.4)
const ANIM_PASS = 2
const TYPE_PASS = 4
const CREDIT_PASS = 2
// Unpacking the station picture (ByteKiller, 10,720 bytes) between the fades: measured 47 frames
const UNPACK = 47
// The tune's fade and the wait after it: in the original the driver's master volume -1 every 3 player ticks, 64
// steps (192 frames), then the loader's 201; here each about as long as a fade (Tenkai's PaletteFade)
const MUSIC_FADE = 40
const MUSIC_WAIT = 40

export class Title {
  declare data: FrontendData['title']
  declare pictures: FrontendPictures
  declare onMusic: TitleMusic
  declare loading: number
  declare screen: Screen
  declare clock: FrameClock
  declare done: boolean
  declare colours: TitleColours
  declare wrap: number
  declare flags: Int16Array
  declare glyphColours: number[]
  declare pending: string | null
  declare phase: TitlePhase
  declare wait: number
  declare fade: PaletteFade
  declare passes: number
  declare mask: number
  declare shade: number
  declare counter: number
  declare page: number
  declare shown: number
  declare hold: number
  declare erasing: boolean
  declare skipping: boolean
  declare last: boolean

  /**
   * @param assets the front end's pictures and data (src/FrontendAssets.ts): data, title, station, logo, scroller
   * @param options
   * @param options.document Where the screen's scratch canvas is made
   * @param options.onMusic (action, seconds): 'play', 'fade' (over seconds), 'stop'
   * @param options.loading frames between the fade in and the animation (the original's loads)
   */
  constructor (assets: FrontendPictures, options: TitleOptions) {
    this.data = assets.data.title
    this.pictures = assets
    this.onMusic = options.onMusic || (() => {})
    this.loading = options.loading === undefined ? 50 : options.loading
    this.screen = new Screen(options.document)
    this.clock = new FrameClock(50)
    this.done = false
    this.colours = {
      black: AmigaColour.components(this.data.palettes.black),
      title: AmigaColour.components(this.data.palettes.title),
      station: AmigaColour.components(this.data.palettes.station)
    }
    // The track: which of its 1,536 lines carry a strip line (from the original's table of ranges), and which.
    // The last two ranges are the remake's own block (2026 TENKAI REMAKE, TOM CULLY, MAIL@TOMCULLY.COM;
    // tools/frontend_data.py), not the original's, and the counter's wrap is later to show it
    this.wrap = this.data.scrollerWrap || 0x4ff
    this.flags = new Int16Array(Math.max(0x600, this.wrap + 200)).fill(-1)
    let n = 0
    for (let t = 0; t < this.flags.length; t++) {
      if (this.data.scrollerRanges.some(([a, b]) => t >= a && t <= b)) this.flags[t] = n++
    }
    // A glyph's colour for rows 0-3 and 4-7: the table of bitplanes (14 and 13 of the station palette)
    this.glyphColours = this.data.creditPlanes.map((planes) => planes.reduce((c: number, on, p) => c | (on ? 1 << p : 0), 0))
    this.pending = null
    this.start('fadein')
  }

  start (phase: TitlePhase): void {
    this.phase = phase
    this.wait = 0
    const s = this.screen
    if (phase === 'fadein') {
      // The picture unpacked into the screen, the palette black, then the fade
      s.surface.blit(this.pictures.title)
      s.setColours(this.colours.black)
      this.fade = new PaletteFade({ from: this.colours.black, to: this.colours.title, every: 5, speed: Geometry.fadeSpeed })
    } else if (phase === 'loading') {
      this.onMusic('play')
      this.wait = this.loading
    } else if (phase === 'anim') {
      // The pass counter, the logo's mask and shading counter, the scroller's counter (a press while the picture
      // faded in or loaded is kept, and goes on to the credits at the first pass: the original forgot it)
      this.passes = 0
      this.mask = 0x80000000 | 0
      this.shade = 0
      this.counter = 0
    } else if (phase === 'credits-out') {
      // The press that ended the title is used up; another while the credits come in skips them
      this.pending = null
      // Fade to black from the title palette (the screen keeps the last pass)
      this.fade = new PaletteFade({ from: this.screen.colours, to: this.colours.black, every: 5, speed: Geometry.fadeSpeed })
    } else if (phase === 'unpack') {
      this.wait = UNPACK
    } else if (phase === 'credits-in') {
      // The station picture in both screens, fading in
      s.surface.blit(this.pictures.station)
      this.fade = new PaletteFade({ from: this.colours.black, to: this.colours.station, every: 5, speed: Geometry.fadeSpeed })
    } else if (phase === 'credits') {
      // The pages' state: page (the original keeps it times 4), characters shown, hold, erasing, skipping,
      // the last page erased (a press while they came in is kept: it ends them at the first pass)
      this.page = 0
      this.shown = 0
      this.hold = 0
      this.erasing = false
      this.skipping = false
      this.last = false
    } else if (phase === 'music') {
      // The text area restored, one frame, swap; then the tune fades and the wait
      this.restoreText()
      this.wait = 1 + MUSIC_WAIT
      this.onMusic('fade', MUSIC_FADE / 50)
    }
  }

  /**
   * A key, fire or a click: `kind` is 'key', 'keyup' (a release: ends the animation, nothing else), 'fire' or
   * 'click'. Taken at any time until the music fades (the game lets input through 300 ms after the title shows):
   * before or during the animation it goes on to the credits, before or during the credits it ends them.
   */
  input (kind: string): void {
    if (this.phase === 'music') return
    if (kind === 'keyup' && this.phase !== 'anim') return
    this.pending = kind
  }

  update (dt: number): void {
    this.advance(this.clock.frames(dt))
  }

  /** Run `frames` frames of 50 a second. */
  advance (frames: number): void {
    for (let i = 0; i < frames && !this.done; i++) this.tick()
  }

  tick (): void {
    const s = this.screen
    switch (this.phase) {
      case 'fadein':
      case 'credits-out':
      case 'credits-in':
        if (this.fade.tick()) s.setColours(this.fade.colours)
        if (this.fade.done) this.start(({ fadein: 'loading', 'credits-out': 'unpack', 'credits-in': 'credits' } as const)[this.phase])
        break
      case 'unpack':
        if (--this.wait <= 0) this.start('credits-in')
        break
      case 'loading':
        if (--this.wait <= 0) this.start('anim')
        break
      case 'anim':
        if (--this.wait > 0) break
        this.wait = ANIM_PASS
        this.animPass()
        if (this.pending) this.start('credits-out')
        break
      case 'credits':
        if (--this.wait > 0) break
        this.creditPass()
        break
      case 'music':
        if (--this.wait <= 0) {
          this.onMusic('stop')
          this.done = true
        }
        break
    }
  }

  // ---- the animated title ----

  animPass (): void {
    this.passes = (this.passes + 1) & 0xffff
    this.scroller()
    this.logo()
  }

  // The column x 32-159 restored from the picture, the counter moved on (0 at 1279; later
  // here, for the remake's block), and
  // each screen line whose track line carries a strip line gets it, colour 0 showing the picture through
  scroller (): void {
    const s = this.screen.surface
    const p = s.pixels
    const title = this.pictures.title.pixels
    this.counter++
    if (this.counter === this.wrap) this.counter = 0
    for (let y = 0; y < 200; y++) {
      const o = y * 320 + 32
      p.set(title.subarray(o, o + 128), o)
      const line = this.flags[this.counter + y]
      if (line >= 0) s.blit(this.pictures.scroller, { sy: line, w: 128, h: 1, dx: 32, dy: y, key: 0 })
    }
  }

  // Until bit 0 of the logo's mask is set, image 0 is ORed into the screen's bitplanes through it, the
  // mask taking one more pixel column (an arithmetic shift right) on passes where the counter is even; then
  // the shading: the image order's entry (shading counter >> 2) & 7 copied whole (each held 4 passes: 0 1 2 3 3 2 1 0)
  logo (): void {
    const p = this.screen.surface.pixels
    const logo = this.pictures.logo.pixels
    if (this.mask & 1) {
      this.shade = (this.shade + 1) & 0xffff
      const image = this.data.logoOrder[(this.shade >> 2) & 7]
      this.screen.surface.blit(this.pictures.logo, { sx: image * 32, w: 32, h: 200 })
      return
    }
    if (!(this.passes & 1)) this.mask >>= 1
    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 32; x++) {
        if (this.mask & (0x80000000 >>> x)) p[y * 320 + x] |= logo[y * 128 + x]
      }
    }
  }

  // ---- the credits ----

  creditPass (): void {
    // The text restored, the page drawn, a frame, the swap
    this.restoreText()
    const typing = this.drawPage()
    this.wait = typing ? TYPE_PASS : CREDIT_PASS
    // The tests after the swap
    if (this.last) return this.start('music')
    this.last = this.page === 5
    if (this.skipping && this.shown === 0) return this.start('music')
    const input = this.pending
    this.pending = null
    if (!input) return
    // A press while the page is empty ends the credits at once; with text shown it erases it first
    if (this.shown === 0) return this.start('music')
    this.hold = 0
    this.erasing = true
    this.skipping = true
  }

  // The top 65 lines x 256 pixels from the clean picture
  restoreText (): void {
    this.screen.surface.blit(this.pictures.station, { w: 256, h: 65 })
  }

  // One pass of the page; true if it typed (and waited two frames more)
  drawPage (): boolean {
    let n = this.shown
    let typing = false
    let draw = false
    if (this.hold) {
      this.hold--
      if (this.hold) draw = true
      else this.erasing = true
    }
    if (!draw) {
      if (this.erasing) {
        n--
        if (n === 0) {
          this.page++
          this.erasing = false
        }
      } else {
        typing = true
        n++
      }
    }
    this.shown = n
    // n + 1 glyphs: a space moves on 8 pixels within the same count, $48 a new line 10 lines lower
    const text = this.data.creditPages[this.page] || []
    const s = this.screen.surface
    let i = 0
    let x = 0
    let top = 0
    for (let k = 0; k <= n; k++) {
      let c = text[i++]
      if (c === undefined) {
        // The end ($FF): the page is complete; hold it 60 passes
        if (!this.hold) this.hold = 60
        break
      }
      if (c === 0x24) {
        x += 8
        c = text[i++]
      }
      if (c === 0x48) {
        top += 10
        x = 0
        c = text[i++]
      }
      // Opaque over the 8 x 8 cell: rows 0-3 colour 14, rows 4-7 colour 13
      const g = (c === undefined ? undefined : this.data.creditFont[c]) || []
      const rows = [0, 1, 2, 3, 4, 5, 6, 7].map((r) => g[r] || 0)
      s.bits(rows.slice(0, 4), x, top, this.glyphColours[0], 8, 0)
      s.bits(rows.slice(4), x, top + 4, this.glyphColours[1], 8, 0)
      x += 8
    }
    return typing
  }

  draw (context: CanvasRenderingContext2D): void {
    this.screen.draw(context)
  }
}
