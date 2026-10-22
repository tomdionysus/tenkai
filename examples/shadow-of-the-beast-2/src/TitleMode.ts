import { IndexedSurface } from '../../../index.ts'
import type { IndexedScene, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'
import { PictureMode } from './PictureMode.ts'
import type { Ram } from './Ram.ts'

/** What the title does to the rest of the game: start a game, and music on or off. */
export interface TitleWorld {
  start (): void
  music (on: boolean): void
}

/**
 * A piece the title blits over its picture: where it is, its picture (colour 0 clear: its mask is its planes ored
 * together, $5686), and what was under it when it was drawn, put back to take it off ($22BC, $22EE, $2334).
 */
export class Piece {
  declare x: number
  declare y: number
  declare image: IndexedSurface
  declare under: IndexedSurface | null

  constructor (x: number, y: number, image: IndexedSurface) {
    this.x = x
    this.y = y
    this.image = image
    this.under = null
  }

  /** What is under it kept, and it drawn. */
  put (screen: IndexedSurface): void {
    const { width, height } = this.image
    this.under = new IndexedSurface({ width, height })
    this.under.blit(screen, { sx: this.x, sy: this.y, w: width, h: height })
    screen.blit(this.image, { dx: this.x, dy: this.y, key: 0 })
  }

  /** What was under it put back. */
  take (screen: IndexedSurface): void {
    if (this.under) screen.blit(this.under, { dx: this.x, dy: this.y })
  }
}

/**
 * The title ($1E86): its picture faded in, then over and over: a wait; the game's name blitted in, flashing, rising
 * 61 lines; the beast's head opening its eye; then twice the credits (fading in from white and out to it) and the
 * menu (the game-over sequence on or off, music on or off, start), its arrow moved with up and down, left after ten
 * seconds without a touch; then the name and the head taken off. Fire while it waits starts a game, and on the
 * menu does what its line says. Its screen is the original's, 320 by 200; its pieces are file 12 as loaded at
 * $70400, read by their addresses there.
 */
export class TitleMode implements Mode {
  /** Where file 12 is loaded, and the screen's start (a row is 40 bytes) */
  static readonly PIECES = 0x70400
  static readonly SCREEN = 0x641dc
  /** The menu's arrow (its row), the game-over sequence on, music on, as the original keeps them */
  static readonly ARROW = 0xbde
  static readonly GAME_OVER = 0xbdf
  static readonly MUSIC = 0xbe0
  /** The arrow's rows at the menu's three lines */
  static readonly LINES = [0x4a, 0x62, 0x87]
  /** The colours the credits and the menu fade through, from white: colours 10, 12 and 13 ($240E) */
  static readonly TEXT_COLOURS = [
    [0xfff, 0xfff, 0xfff], [0xeee, 0xeee, 0xeee], [0xddd, 0xddd, 0xddd], [0xccc, 0xccc, 0xccc],
    [0xbbb, 0xbbb, 0xbbb], [0xaaa, 0xaaa, 0xaaa], [0x999, 0x999, 0x999], [0x888, 0x988, 0x888],
    [0x777, 0x988, 0x777], [0x666, 0x988, 0x766], [0x555, 0x988, 0x755], [0x555, 0x988, 0x744],
    [0x555, 0x988, 0x734], [0x555, 0x988, 0x724], [0x555, 0x988, 0x714], [0x555, 0x988, 0x704]
  ]
  static readonly TEXT = [10, 12, 13]
  /** The colour the name and the head flash in */
  static readonly FLASH = 11
  /** Where the 320 wide screen is on the remake's */
  static readonly AT = { x: -16, y: 0 }

  declare frame: IndexedSurface
  declare display: IndexedScene
  declare input: Input
  declare ram: Ram
  declare world: TitleWorld
  /** The title's picture, and file 12 */
  declare picture: IndexedSurface
  declare pieces: Uint8Array
  /** Its colours as they are shown now */
  declare colours: number[]
  declare palette: number[]
  declare screen: IndexedSurface
  declare script: Generator<void, void, void> | null

  constructor ({ frame, display, input, ram, picture, palette, pieces, world }: { frame: IndexedSurface, display: IndexedScene, input: Input, ram: Ram, picture: IndexedSurface, palette: number[], pieces: Uint8Array, world: TitleWorld }) {
    this.frame = frame
    this.display = display
    this.input = input
    this.ram = ram
    this.picture = picture
    this.palette = palette
    this.pieces = pieces
    this.world = world
    this.colours = new Array(32).fill(0)
    this.screen = new IndexedSurface({ width: picture.width, height: picture.height })
    this.script = null
  }

  /** A piece of file 12 at an address there, w bytes wide and h lines, five planes one after another. */
  image (address: number, bytes: number, h: number): IndexedSurface {
    const w = bytes * 8
    const out = new IndexedSurface({ width: w, height: h })
    const base = address - TitleMode.PIECES
    const plane = bytes * h
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = 0
        for (let k = 0; k < 5; k++) v |= ((this.pieces[base + k * plane + y * bytes + (x >> 3)] >> (7 - (x & 7))) & 1) << k
        out.pixels[y * w + x] = v
      }
    }
    return out
  }

  /** A piece at a screen address. */
  piece (screen: number, address: number, bytes: number, h: number): Piece {
    const offset = screen - TitleMode.SCREEN
    return new Piece((offset % 40) * 8, Math.floor(offset / 40), this.image(address, bytes, h))
  }

  enter (): void {
    this.screen.blit(this.picture)
    this.colours.fill(0)
    this.script = this.run()
    this.show()
  }

  update (): void {
    // Its end is a game started: nothing more of it shown
    if (this.script?.next().done) return
    this.show()
  }

  show (): void {
    this.frame.clear(0)
    this.frame.blit(this.screen, { dx: TitleMode.AT.x, dy: TitleMode.AT.y })
    const palette = Colours.palette(this.colours)
    this.display.palette = palette
    this.display.regions = [{ from: 0, palette }]
  }

  get fire (): boolean { return this.input.down('fire') }

  /** A frame's wait. */
  * wait (n: number): Generator<void, void, void> {
    for (let i = 0; i < n; i++) yield
  }

  /** A wait that fire ends: whether it did. */
  * waitOrFire (n: number): Generator<void, boolean, void> {
    for (let i = 0; i < n; i++) {
      if (this.fire) return true
      yield
    }
    return false
  }

  /** Colour 11 flashed from white to black, a step every two frames ($2366). */
  * flash (): Generator<void, void, void> {
    for (let c = 0xfff; c >= 0; c -= 0x111) {
      this.colours[TitleMode.FLASH] = c
      yield * this.wait(2)
    }
  }

  /** The credits' and the menu's colours set to a step of their fade. */
  text (step: number): void {
    TitleMode.TEXT.forEach((n, i) => { this.colours[n] = TitleMode.TEXT_COLOURS[step][i] })
  }

  /** The text's colours from a step to another, three frames a step. */
  * fadeText (steps: number[]): Generator<void, void, void> {
    for (const s of steps) {
      yield * this.wait(3)
      this.text(s)
    }
  }

  /** The picture's colours from black ($4504E): five frames a step, darkest first. */
  * fadeIn (): Generator<void, void, void> {
    const steps = PictureMode.fade(this.palette)
    for (let k = PictureMode.STEPS - 1; k >= 0; k--) {
      yield * this.wait(PictureMode.STEP_FRAMES)
      this.colours = steps[k].slice()
    }
  }

  /** The title's sequence, one frame at each yield. */
  * run (): Generator<void, void, void> {
    const s = this.screen
    const ram = this.ram
    yield * this.fadeIn()
    const name = this.piece(0x64cd4, 0x72700, 24, 34)
    const head = Array.from({ length: 8 }, (_, k) => this.piece(0x6491c, 0x70400 + k * 0x460, 8, 28))
    const credits = this.piece(0x64dc0, 0x736f0, 32, 103)
    const menu = this.piece(0x64e40, 0x77750, 16, 78)
    const arrow = this.piece(0x656fa, 0x78fb0, 6, 24)
    const on = (screen: number): Piece => this.piece(screen, 0x79280, 4, 12)
    const off = (screen: number): Piece => this.piece(screen, 0x79370, 4, 17)
    const switches = [0x64e52, 0x6523a]
    const flags = [TitleMode.GAME_OVER, TitleMode.MUSIC]
    const up = Array.from({ length: 16 }, (_, k) => k)
    const down = up.slice().reverse()
    for (;;) {
      if (yield * this.waitOrFire(301)) return this.world.start()
      // The name: drawn, flashed, then up a line a frame
      name.y = 70
      name.put(s)
      yield * this.flash()
      yield * this.wait(41)
      for (let i = 0; i < 61; i++) {
        name.take(s)
        name.y--
        name.put(s)
        yield
      }
      yield * this.wait(76)
      // The head, a frame of it every two
      let shown = head[0]
      shown.put(s)
      yield * this.wait(2)
      for (let k = 1; k < 8; k++) {
        shown.take(s)
        shown = head[k]
        shown.put(s)
        yield * this.wait(2)
      }
      yield * this.flash()
      for (let round = 0; round < 2; round++) {
        yield * this.wait(51)
        // The credits, from white
        this.text(0)
        credits.put(s)
        yield * this.fadeText(up.slice(1))
        if (yield * this.waitOrFire(601)) return this.world.start()
        yield * this.fadeText(down)
        credits.take(s)
        yield * this.wait(51)
        // The menu
        let arrowRow = ram.b(TitleMode.ARROW)
        arrow.y = arrowRow
        const marks = switches.map((at, i) => (ram.b(flags[i]) ? on(at) : off(at)))
        menu.put(s)
        arrow.put(s)
        for (const m of marks) m.put(s)
        yield * this.fadeText(up.slice(1))
        let idle = 600
        let fireHeld = true
        while (idle > 0) {
          const way = this.input.down('up') ? -1 : this.input.down('down') ? 1 : 0
          const at = TitleMode.LINES.indexOf(arrowRow)
          const next = TitleMode.LINES[at + way]
          if (way && next !== undefined) {
            // The arrow to the next line, a line a frame
            while (arrowRow !== next) {
              yield
              arrow.take(s)
              arrowRow += way
              arrow.y = arrowRow
              arrow.put(s)
            }
            ram.setB(TitleMode.ARROW, arrowRow)
            idle = 600
            continue
          }
          if (this.fire && !fireHeld) {
            fireHeld = true
            idle = 600
            if (at === 2) return this.world.start()
            const i = at
            ram.setB(flags[i], ram.b(flags[i]) ? 0 : 0xff)
            if (i === 1) this.world.music(ram.b(flags[i]) !== 0)
            yield
            marks[i].take(s)
            marks[i] = ram.b(flags[i]) ? on(switches[i]) : off(switches[i])
            marks[i].put(s)
            continue
          }
          if (!this.fire) fireHeld = false
          yield
          idle--
        }
        yield * this.fadeText(down)
        menu.take(s)
        arrow.take(s)
        for (const m of marks) m.take(s)
      }
      yield
      name.take(s)
      shown.take(s)
    }
  }
}
