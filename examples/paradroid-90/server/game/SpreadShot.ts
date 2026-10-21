// One of a spread's three shots (the raiders' weapon, see Shot): pushed out along its own heading, its picture's
// thirteen frames (a point of colour flickering), then gone; it bursts on a wall (its point gone).

import { Thing } from './Thing.ts'
import { Particle } from './Particle.ts'
import type { Deck } from './Deck.ts'
import type { Turns } from './types.ts'

const ROBOTS_SHOT = 0x100
const DROIDS_SHOT = 0x200
const POINT = 0x14
const DEPTH = 0x10
const FLICKER = 'spreadShotFlicker'
const BURST_SOUND = 67

export class SpreadShot extends Thing {
  declare heading: number
  declare deck: Deck
  declare robots: boolean
  declare vx: number
  declare vy: number
  declare screenX: number
  declare screenY: number

  constructor ({ heading, parent, deck, robots }: { heading: number, parent: Thing, deck: Deck, robots: boolean }) {
    super({ x: parent.x, y: parent.y, depth: DEPTH })
    this.onDeck = true
    this.draw = POINT
    this.heading = heading
    this.deck = deck
    this.robots = robots
    this.kept = parent.kept
    this.vx = 0
    this.vy = 0
    this.screenX = 0 // where it was last put on the screen (until then, nowhere)
    this.screenY = 0
  }

  * life (): Turns {
    this.px = this.px + 8
    this.py = this.py + 8
    this.animate(FLICKER)
    const [vx, vy] = this.deck.geometry.velocity(9216, this.heading)
    this.vx = vx
    this.vy = vy
    this.deck.contacts.give(this, 0, 0)
    const passes = 14
    let way = this.deck.map.clear(this, { left: 0, right: 0, top: 0, bottom: 0 })
    for (let age = 0; age < passes; age++) {
      if (way === 'off') return
      if (way === 'walled') return yield * this.burst()
      this.toScreen()
      yield
      if (age === 0) {
        this.x = (this.x + this.vx) | 0
        this.y = (this.y + this.vy) | 0
        this.deck.contacts.give(this, 0x40 | (this.robots ? ROBOTS_SHOT : DROIDS_SHOT), 0)
      } else {
        if (this.screenY < -32 || this.screenY > 232) return
        this.x = (this.x + this.vx) | 0
        this.y = (this.y + this.vy) | 0
      }
      way = this.deck.map.clear(this, { left: 0, right: 0, top: 0, bottom: 0 })
    }
  }

  * burst (): Turns {
    this.holdAnimation()
    this.draw = 0
    this.px = this.px - 8
    this.py = this.py - 8
    this.screenX = this.screenX - 8
    this.deck.sound(this, BURST_SOUND)
    this.deck.contacts.give(this, 0, 8)
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) this.deck.things.addAfter(this, new Particle({ kind: 'small', from: this, deck: this.deck }))
      yield
    }
  }

  toScreen (): void {
    this.screenX = this.px
    this.screenY = this.deck.screenY(this.py)
  }
}
