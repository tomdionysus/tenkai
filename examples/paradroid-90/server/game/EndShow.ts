// The droid's end: a framed window over hexagons, a row of static, a picture that falls away; faded in, "Transmission
// Terminated" typed, held until fire (or a while), faded out.

import { Thing } from './Thing.ts'
import { Hexagons } from './Hexagons.ts'
import { GetReady } from './GetReady.ts'
import { StaticRow } from './StaticRow.ts'
import { Typist } from './Typist.ts'
import { Lasting } from './Lasting.ts'
import type { LastingLook } from './Lasting.ts'
import type { Things } from './Things.ts'
import type { Dice } from './Dice.ts'
import type { Fade } from './Fade.ts'
import type { Stick } from './Stick.ts'
import type { Sounds } from './Sounds.ts'
import type { TypingParts } from './Typing.ts'
import type { Turns } from './types.ts'

const HOLD = 225
const PICTURE_HOLD = 70 // the picture that falls away: held, then falling
const PICTURE_FALL = 100
const FRAME_PASSES = 3
// Its pictures: the screen cleared (a box of colour 1) for two passes, the window (a box of colour 2 within its clip),
// two pictures of colour bars (the first falling a quarter of a line a pass, within a clip of its own)
const BOX = 0x30
const WINDOW: LastingLook = { draw: BOX, step: 2, depth: 4, clip: { top: 32, barTop: 31, bottom: 176, left: 32, right: 288 } }
const FALLING: LastingLook = { draw: 0x08, frameBase: 8, depth: 8, offset: 0x1d, clip: { top: 32, barTop: 31, bottom: 132, left: 32, right: 288 } }
const FALLING_Y = 0x4a
const FALL_SPEED = 0x4000
const STANDING: LastingLook = { draw: 0x08, frameBase: 9, depth: 0xc, offset: 0x1b }
const STANDING_Y = 0x68
const WORDS_SOUNDS = 0x210021 // as its words are typed (three channels)
const WORDS_MORE = 0x21

/** The options of an {@link EndShow}. */
export interface EndShowOptions {
  things: Things
  dice: Dice
  fade: Fade
  stick: Stick
  typing: TypingParts
  sounds: Sounds
  done: () => void
}

export class EndShow extends Thing {
  declare sounds: Sounds
  declare things: Things
  declare dice: Dice
  declare fade: Fade
  declare stick: Stick
  declare typist: Typist
  declare words: string
  declare done: () => void
  declare hexagons?: Hexagons

  /**
   * @param options
   * @param options.things
   * @param options.dice
   * @param options.fade
   * @param options.stick
   * @param options.typing the typing's parts: { text, entrances, words } (words: the text's name)
   * @param options.sounds the player's sound
   * @param options.done `()` when it has faded out
   */
  constructor ({ things, dice, fade, stick, typing, sounds, done }: EndShowOptions) {
    super()
    this.sounds = sounds
    this.things = things
    this.dice = dice
    this.fade = fade
    this.stick = stick
    this.typist = new Typist({ owner: this, text: typing.text, things, entrances: typing.entrances, shadowed: typing.shadowed })
    this.words = typing.words
    this.done = done
    this.draw = BOX
    this.heldStep = 1
  }

  * life (): Turns {
    yield
    yield
    this.hidden = true
    // Its parts, each following it in the turns (the last made first)
    this.things.addAfter(this, new StaticRow({ things: this.things, dice: this.dice }))
    this.things.addAfter(this, new Lasting({ passes: FRAME_PASSES, look: WINDOW }))
    this.hexagons = this.things.addAfter(this, new Hexagons({ things: this.things, dice: this.dice, places: GetReady.HEXAGONS, choose: GetReady.PICTURE }))
    this.things.addAfter(this, new Lasting({ passes: PICTURE_HOLD + PICTURE_FALL + 1, look: FALLING, y: FALLING_Y, drift: { after: PICTURE_HOLD, vx: 0, vy: FALL_SPEED } }))
    this.things.addAfter(this, new Lasting({ look: STANDING, y: STANDING_Y }))
    this.fade.in('end')
    while (!this.fade.on()) yield
    this.sounds.sounds(WORDS_SOUNDS, WORDS_MORE)
    this.typist.from(this.words)
    while (!this.typist.letter()) yield
    for (let i = 0; i < HOLD; i++) {
      if (this.stick.pressed) break
      yield
    }
    this.fade.out()
    while (!this.fade.on()) yield
    this.done()
  }
}
