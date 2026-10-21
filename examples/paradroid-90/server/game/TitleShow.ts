// The title: the screen cleared, a backdrop of hexagons, the Paradroid 90 logo faded in (seven pieces, each with its
// shadow, and two loose pieces of colour bars, the first's picture one of three at random, the second's one to either
// side of it), then the byline typed; the logo slides down to make room for the remake's credit (where the crack put
// its words), up again for the credits, down for the Hall of Fame, and the title fades out and asks to be shown again. The title is the logo's
// first piece; the others follow it.

import { Thing } from './Thing.ts'
import { Hexagons } from './Hexagons.ts'
import { Lasting } from './Lasting.ts'
import type { LastingLook } from './Lasting.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Fade } from './Fade.ts'
import type { Typing } from './Typing.ts'
import type { Sounds } from './Sounds.ts'
import type { Turns } from './types.ts'

/** The words shown under the logo. */
export type TitleWords = 'byline' | 'remake' | 'credits' | 'hallOfFame'

const LOGO_X = 48
const LOGO_Y = 20
// The logo's slide: a pass at 1, a pass at 2, 43 at 3, a pass at 2, a pass at 1 (135 lines)
const SLIDE: number[] = [1, 2, ...new Array<number>(43).fill(3), 2, 1]
const HOLD_FIRST = 35 + 160
const HOLD = 200
// Its pictures: the logo's pieces (kept sprites, a step each, 32 apart), their shadows 6 down and across, the loose
// pieces' colour bars over 28 lines; the screen cleared by a box of colour 1 for two passes
const PIECE = { draw: 0x3c, frameBase: 0x7a, depth: 0x14 } satisfies LastingLook
const PIECES = 6
const PIECE_WIDTH = 32
const SHADOW: LastingLook = { draw: 0x28, frameBase: 0x7a, depth: 8 }
const SHADOW_OFFSET = 6
const LOOSE: LastingLook = { draw: 0x0c, depth: 0x10, offset: 0x1c }
const LOOSE_OTHER: LastingLook = { draw: 0x08, depth: 0x10, offset: 0x1c }
const CLEAR: LastingLook = { draw: 0x30, step: 1 }
const CLEAR_PASSES = 3
const TUNE = 1

/** The options of a {@link TitleShow}. */
export interface TitleShowOptions {
  things: Things
  dice: Dice
  fade: Fade
  typing: Typing
  sounds: Sounds
  done: () => void
}

export class TitleShow extends Thing {
  declare sounds: Sounds
  declare things: Things
  declare dice: Dice
  declare fade: Fade
  declare typing: Typing
  declare done: () => void
  declare loose: [number, number] | null
  declare words: TitleWords | null

  /**
   * @param options
   * @param options.things where its parts take their turns
   * @param options.dice
   * @param options.fade
   * @param options.typing what it types
   * @param options.sounds the player's sound
   * @param options.done called when the title has run its course (it is shown again)
   */
  constructor ({ things, dice, fade, typing, sounds, done }: TitleShowOptions) {
    super({ x: LOGO_X << 16, y: LOGO_Y << 16, depth: PIECE.depth })
    this.sounds = sounds
    this.things = things
    this.dice = dice
    this.fade = fade
    this.typing = typing
    this.done = done
    this.draw = PIECE.draw
    this.frameBase = PIECE.frameBase
    this.hidden = true
    this.loose = null
    /** The words shown under the logo: 'byline', 'remake', 'credits', 'hallOfFame'. */
    this.words = null
  }

  /** The hexagons' places: eleven columns 24 apart, 32 down, five and six in turn. */
  static get HEXAGONS (): [number, number][] {
    return Hexagons.columns({ x: 24, y: 24, step: 32, across: 24, columns: [5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5], offsets: [0, -16, 0, -16, 0, -16, 0, -16, 0, -16, 0] })
  }

  /** The logo's place on the screen. */
  get logo (): { x: number, y: number } { return { x: this.px, y: this.py } }

  * life (): Turns {
    this.fade.in('title')
    this.things.addAfter(this, new Lasting({ passes: CLEAR_PASSES, look: CLEAR }))
    this.things.addAfter(this, new Hexagons({
      things: this.things,
      dice: this.dice,
      places: TitleShow.HEXAGONS,
      choose: (n) => {
        switch (n) {
          case 0: return 1
          case 1: return 2
          case 2: case 3: case 4: case 5: case 6: return null
          default: return 0
        }
      }
    }))
    yield
    yield
    this.hidden = false
    this.pieces()
    while (!this.fade.on()) yield
    this.sounds.music(TUNE)
    yield * this.show('byline', HOLD_FIRST)
    yield * this.slide(1)
    yield * this.show('remake', HOLD)
    yield * this.slide(-1)
    yield * this.show('credits', HOLD)
    yield * this.slide(1)
    yield * this.show('hallOfFame', HOLD)
    this.fade.out()
    while (!this.fade.on()) yield
    this.done()
    yield
  }

  // The logo's other pieces, each following it (the last made first in the turns): the loose pieces (their pictures
  // drawn in their first turns, the first's then the second's), its shadow, the six pieces with theirs
  pieces (): void {
    this.things.addAfter(this, new Lasting({
      look: LOOSE,
      follows: this,
      chosen: (first) => {
        first.frameBase = this.dice.another(0, 3)
        this.things.addAfter(first, new Lasting({
          look: LOOSE_OTHER,
          follows: first,
          chosen: (second) => {
            second.frameBase = (first.frameBase + (this.dice.coin() ? 3 : 1)) & 3
            this.loose = [first.frameBase, second.frameBase]
            return true
          }
        }))
        return true
      }
    }))
    this.shadow(this)
    for (let i = 1; i <= PIECES; i++) {
      this.things.addAfter(this, new Lasting({
        look: Object.assign({ step: i }, PIECE),
        follows: this,
        across: i * PIECE_WIDTH,
        chosen: (p) => {
          this.shadow(p)
          p.follow()
          return true
        }
      }))
    }
  }

  // A piece's shadow, following it
  shadow (piece: Thing): void {
    this.things.addAfter(piece, new Lasting({ look: SHADOW, follows: piece, across: SHADOW_OFFSET, down: SHADOW_OFFSET, sameFrame: true }))
  }

  // Words typed under the logo, then held
  * show (words: TitleWords, passes: number): Turns {
    this.words = words
    this.typing.type('title' + words[0].toUpperCase() + words.slice(1), { after: this })
    yield * this.wait(passes)
  }

  * slide (way: number): Turns {
    for (const step of SLIDE) {
      this.y = (this.y + ((step * way) << 16)) | 0
      yield
    }
  }
}
