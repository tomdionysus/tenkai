// One of a shot trap's emitters: after a random wait (up to seven passes) it shows and is a robots' shot of weight 2
// to what it touches, until its trap is let alone; then it closes.

import { Thing } from './Thing.ts'
import { Frames } from './Frames.ts'
import type { Deck } from './Deck.ts'
import type { ShotTrap } from './ShotTrap.ts'
import type { Turns } from './types.ts'

const SHOT = 0x140 // a robots' shot of weight 2
const BOX = 184
const WAIT = 7
const CLOSE_PASSES = 7
const SPRITE = 4
const DEPTH = 0x1c
const PICTURE = 0xad
const OPEN = 'trapOpening'
const CLOSING = 'trapClosing'
const SOUND = 64 // each time its picture comes round

export class TrapEmitter extends Thing {
  declare trap: ShotTrap
  declare deck: Deck
  declare frames: Frames

  /**
   * @param options
   * @param options.trap
   * @param options.deck
   * @param options.x where it sits (16.16)
   * @param options.y
   */
  constructor ({ trap, deck, x, y }: { trap: ShotTrap, deck: Deck, x: number, y: number }) {
    super({ x, y, depth: DEPTH })
    this.trap = trap
    this.deck = deck
    this.hidden = true
    this.onDeck = true
    this.draw = SPRITE
    this.frameBase = PICTURE
  }

  * life (): Turns {
    const wait = this.deck.dice.masked(WAIT)
    for (let i = 0; i < wait; i++) {
      if (this.trap.ending) return yield * this.close()
      yield
    }
    this.hidden = false
    this.animate(OPEN)
    this.deck.contacts.give(this, SHOT, BOX)
    for (;;) {
      if (this.trap.ending) return yield * this.close()
      yield
      if (this.frames.result >= Frames.RESTARTED) this.deck.sound(this, SOUND)
    }
  }

  * close (): Turns {
    this.deck.contacts.give(this, 0, BOX)
    this.animate(CLOSING)
    yield * this.wait(CLOSE_PASSES)
  }
}
