// A spark a shot leaves behind: one of four short flickers, the flame's and the 001's drifting off at a random
// heading, the 999's shot's staying where it fell.

import { Thing } from './Thing.js'

const HEADINGS = 255
const POINT = 0x14
const DEPTH = 0x14
// Each kind of trail: its four flickers' frames and animations (its colours), its drift (none: it stays), how far
// from the shot it starts
const KINDS = {
  shot: { flickers: [5, 4, 3, 2], looks: ['shotTrail0', 'shotTrail1', 'shotTrail2', 'shotTrail3'], speed: 384, offset: 8 },
  flame: { flickers: [7, 6, 5, 4], looks: ['flameTrail0', 'flameTrail1', 'flameTrail2', 'flameTrail3'], speed: 512, offset: 8 },
  ghost: { flickers: [7, 6, 5, 4], looks: ['ghostTrail0', 'ghostTrail1', 'ghostTrail2', 'ghostTrail3'], speed: 0, offset: 16 }
}

export class Trail extends Thing {
  /**
   * @param {object} options
   * @param {string} options.kind 'shot', 'flame' or 'ghost'
   * @param {Thing} options.from the shot
   * @param {Deck} options.deck
   */
  constructor ({ kind, from, deck }) {
    super({ x: from.x + (KINDS[kind].offset << 16), y: from.y + (KINDS[kind].offset << 16), depth: DEPTH })
    this.rules = KINDS[kind]
    this.deck = deck
    this.onDeck = true
    this.draw = POINT
  }

  * life () {
    const r = this.rules
    this.flicker = this.deck.dice.masked(3)
    this.animate(r.looks[this.flicker])
    let vx = 0
    let vy = 0
    if (r.speed) {
      const heading = this.deck.dice.between(0, HEADINGS)
      ;[vx, vy] = this.deck.geometry.velocity(r.speed, heading)
    }
    for (let i = 0; i <= r.flickers[this.flicker]; i++) {
      this.x = (this.x + vx) | 0
      this.y = (this.y + vy) | 0
      yield
    }
  }
}
