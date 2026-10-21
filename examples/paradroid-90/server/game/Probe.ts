// The droid's transfer probe, put out while fire is held with the stick still: it reaches out ahead of the droid for
// six passes, then carries the transfer contact (a robot it touches becomes the droid's target), crackling one pass
// in four (robots hear it as a shot); when fire is let go, or the droid's energy is gone, it draws back over four
// passes and ends. A wall in its way hides it for a pass.

import { Thing } from './Thing.ts'
import type { Droid } from './Droid.ts'
import type { Deck } from './Deck.ts'
import type { MoveBox, Turns } from './types.ts'

const START_SPEED = 0x1000
const REACH_PASSES = 6
const REACH_SPEED = 2048
const BACK_PASSES = 4
const BACK_SPEED = -3072
const TRANSFER = 0x400
const TRANSFER_MODE = 0x4000
const BOX = 24
const CLEAR_BOX: MoveBox = { left: 2, right: 13, top: 2, bottom: 13 }
// Its picture: a sprite turned the way it reaches (eight ways), crackling between two frames
const SPRITE = 4
const DEPTH = 0x14
const PICTURE = 0x103
const CRACKLING = 'probeCrackling'
const TURN_ADD = 16
const TURN_SHIFT = 5
const SOUND = 58 // its reaching out, and its crackle

export class Probe extends Thing {
  declare droid: Droid
  declare deck: Deck
  declare speed: number
  declare heading: number

  /**
   * @param options
   * @param options.droid
   * @param options.deck
   */
  constructor ({ droid, deck }: { droid: Droid, deck: Deck }) {
    super({ depth: DEPTH })
    this.droid = droid
    this.deck = deck
    this.onDeck = true
    this.draw = SPRITE
    this.frameBase = PICTURE
    this.speed = START_SPEED
    this.heading = 0
    this.hidden = true
  }

  * life (): Turns {
    yield
    yield
    this.deck.soundOn(SOUND, 2)
    this.animate(CRACKLING)
    // Reaching out
    for (let i = 0; i < REACH_PASSES; i++) {
      this.speed = Probe.faster(this.speed, REACH_SPEED)
      const way = this.beside()
      if (way === 'off') return yield * this.drawBack()
      this.hidden = way === 'walled'
      yield
    }
    // Carrying the transfer contact
    this.deck.contacts.give(this, TRANSFER, BOX)
    for (;;) {
      if (!(this.droid.contactKind & TRANSFER_MODE) || !this.droid.voyager.player.energy) return yield * this.drawBack()
      if (this.deck.dice.masked(3) === 0) {
        this.deck.soundOn(SOUND, 2)
        this.deck.shotFired = true
      }
      const way = this.beside()
      if (way === 'off') return yield * this.drawBack()
      this.hidden = way === 'walled'
      yield
    }
  }

  // Drawing back, then gone
  * drawBack (): Turns {
    this.deck.contacts.give(this, 0, BOX)
    for (let i = 0; i < BACK_PASSES; i++) {
      this.speed = Probe.faster(this.speed, BACK_SPEED)
      const way = this.beside()
      if (way === 'off') break
      this.hidden = way === 'walled'
      yield
    }
  }

  // Placed ahead of the droid along its facing, by its speed; whether a wall or the deck's edge is in its box
  beside (): 'off' | 'walled' | null {
    this.heading = this.droid.facing
    this.frameTurn = ((this.heading & 0xff00) | ((this.heading + TURN_ADD) & 0xff)) >>> TURN_SHIFT
    const [vx, vy] = this.deck.geometry.velocity(this.speed, this.heading)
    this.x = (this.droid.x + vx) | 0
    this.y = (this.droid.y + vy) | 0
    return this.deck.map.clear(this, CLEAR_BOX)
  }

  // A speed changed by a step; below nothing it stops
  static faster (speed: number, step: number): number {
    const s = (speed + step) & 0xffff
    return s & 0x8000 ? 0 : s
  }
}
