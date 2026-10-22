import type { IndexedScene, IndexedSurface, Input, Palette } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'

/** How long a picture stays: until fire is pressed, a number of frames, or for good. */
export type Hold = 'fire' | 'forever' | number

/** What a picture is shown with. */
export interface PictureOptions {
  /** The picture, in the Amiga's colour numbers */
  picture: IndexedSurface
  /** Its 32 colours ($RGB words; colour 0 black) */
  colours: number[]
  /** Where its top left is on the screen */
  at: { x: number, y: number }
  /** Whether it fades in from black and out to black ($4504E, $450CE) or is shown at once */
  fade: boolean
  hold: Hold
  /** What comes after it */
  then: () => void
}

/**
 * A full picture over the whole screen: the pictures while a place loads, the game over and the ending. A fade is
 * the original's: sixteen sets of colours made from the picture's, each a step darker in every component (none
 * below 0), the first already a step darker than the picture's; each shown five frames, darkest first going in and
 * last going out.
 */
export class PictureMode implements Mode {
  static readonly STEPS = 16
  static readonly STEP_FRAMES = 5

  declare frame: IndexedSurface
  declare display: IndexedScene
  declare input: Input
  declare options: PictureOptions
  /** The fade's colours, from a step darker than the picture's to black */
  declare steps: Palette[]
  declare phase: 'in' | 'hold' | 'out'
  /** Frames into the phase */
  declare frames: number
  declare black: Palette

  constructor ({ frame, display, input }: { frame: IndexedSurface, display: IndexedScene, input: Input }) {
    this.frame = frame
    this.display = display
    this.input = input
    this.steps = []
    this.phase = 'hold'
    this.frames = 0
    this.black = Colours.palette([])
  }

  /** The fade's sets of colours: each a step darker in every component than the one before. */
  static fade (colours: number[]): number[][] {
    const out: number[][] = []
    let from = colours
    for (let k = 0; k < PictureMode.STEPS; k++) {
      from = from.map((c, i) => (i === 0 ? 0 : PictureMode.darker(c)))
      out.push(from)
    }
    return out
  }

  /** A colour one step darker in each component, none below 0. */
  static darker (c: number): number {
    const r = (c >> 8) & 15
    const g = (c >> 4) & 15
    const b = c & 15
    return (Math.max(0, r - 1) << 8) | (Math.max(0, g - 1) << 4) | Math.max(0, b - 1)
  }

  /** Show a picture. */
  show (options: PictureOptions): this {
    this.options = options
    this.steps = options.fade ? PictureMode.fade(options.colours).map((c) => Colours.palette(c)) : []
    this.phase = options.fade ? 'in' : 'hold'
    this.frames = 0
    const f = this.frame
    f.clear(0)
    f.blit(options.picture, { dx: options.at.x, dy: options.at.y })
    this.colour(options.fade ? this.black : Colours.palette(options.colours))
    return this
  }

  colour (palette: Palette): void {
    this.display.palette = palette
    this.display.regions = [{ from: 0, palette }]
  }

  update (): void {
    const o = this.options
    this.frames++
    if (this.phase === 'in') {
      // Five frames, then the next set, darkest first
      if (this.frames % PictureMode.STEP_FRAMES === 0) this.colour(this.steps[PictureMode.STEPS - this.frames / PictureMode.STEP_FRAMES])
      if (this.frames === PictureMode.STEPS * PictureMode.STEP_FRAMES) this.next('hold')
    } else if (this.phase === 'hold') {
      const over = o.hold === 'fire' ? this.input.pressed('fire') : typeof o.hold === 'number' && this.frames >= o.hold
      if (over) {
        if (o.fade) this.next('out')
        else o.then()
      }
    } else {
      if (this.frames % PictureMode.STEP_FRAMES === 0) this.colour(this.steps[this.frames / PictureMode.STEP_FRAMES - 1])
      if (this.frames === PictureMode.STEPS * PictureMode.STEP_FRAMES) o.then()
    }
  }

  next (phase: 'hold' | 'out'): void {
    this.phase = phase
    this.frames = 0
  }
}
