// A spark a shot leaves behind: one of four short flickers, the flame's and the 001's drifting off at a random
// heading, the 999's shot's staying where it fell.

import { Thing } from './Thing.ts'
import type { Deck } from './Deck.ts'
import type { Turns } from './types.ts'

const HEADINGS = 255
const POINT = 0x14
const DEPTH = 0x14
// Each kind of trail: its four flickers' frames and animations (its colours), its drift (none: it stays), how far
// from the shot it starts
interface TrailKind {
  flickers: number[]
  looks: string[]
  speed: number
  offset: number
}

/** A kind of trail. */
export type TrailName = 'shot' | 'flame' | 'ghost'

const KINDS: Record<TrailName, TrailKind> = {
  shot: { flickers: [5, 4, 3, 2], looks: ['shotTrail0', 'shotTrail1', 'shotTrail2', 'shotTrail3'], speed: 384, offset: 8 },
  flame: { flickers: [7, 6, 5, 4], looks: ['flameTrail0', 'flameTrail1', 'flameTrail2', 'flameTrail3'], speed: 512, offset: 8 },
  ghost: { flickers: [7, 6, 5, 4], looks: ['ghostTrail0', 'ghostTrail1', 'ghostTrail2', 'ghostTrail3'], speed: 0, offset: 16 }
}

export class Trail extends Thing {
  declare rules: TrailKind
  declare deck: Deck
  declare flicker: number

  /**
   * @param options
   * @param options.kind 'shot', 'flame' or 'ghost'
   * @param options.from the shot
   * @param options.deck
   */
  constructor ({ kind, from, deck }: { kind: TrailName, from: Thing, deck: Deck }) {
    super({ x: from.x + (KINDS[kind].offset << 16), y: from.y + (KINDS[kind].offset << 16), depth: DEPTH })
    this.rules = KINDS[kind]
    this.deck = deck
    this.onDeck = true
    this.draw = POINT
  }

  * life (): Turns {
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
