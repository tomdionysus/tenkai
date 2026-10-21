// The body of the robot whose form the droid has taken: it sits over the droid, turns toward the droid's facing at
// the form's rate, and (for most forms) fires the form's weapon along its own heading when the droid asks. When the
// form is lost it explodes. It looks as the robot: its class's picture with its shadow, by its heading; the 614's and
// 742's legs walk while the droid moves, the 999 recoils when it fires.

import { Thing } from './Thing.ts'
import { Shot } from './Shot.ts'
import type { Droid } from './Droid.ts'
import type { Deck } from './Deck.ts'
import type { RobotClass } from '../../common/RobotClass.ts'
import type { Frames } from './Frames.ts'
import type { Turns } from './types.ts'

const CENTRE = 8 // the body's place from the droid's
const HALF_WAY = 0x10
const WAYS = 0xe0

// The bodies by class (by number in the class table): whether they fire
const FIRES: Record<number, boolean> = { 1: false, 2: false, 3: false, 4: true, 5: true, 6: true, 8: true, 9: true, 10: true, 11: true, 12: false, 14: true }
const SHADOWED = 0x40
const DEPTH = 0x10
const LEGS: Record<number, string> = { 5: 'legsWalking', 8: 'legsWalking' } // walking while the droid moves
const RECOIL: Record<number, string> = { 14: 'heavyRecoil' }

export class FormBody extends Thing {
  declare droid: Droid
  declare deck: Deck
  declare form: number
  declare heading: number
  declare facing: number
  declare counter: number
  declare aim: number

  /**
   * @param options
   * @param options.droid
   * @param options.deck
   * @param options.form its class's number
   */
  constructor ({ droid, deck, form }: { droid: Droid, deck: Deck, form: number }) {
    super({ depth: DEPTH })
    this.droid = droid
    this.deck = deck
    this.form = form
    this.onDeck = true
    this.draw = SHADOWED
    this.turnsFrame = true
    this.kept = true
    this.heading = droid.heading
    this.facing = 0
    this.counter = 0
    if (!(form in FIRES)) throw new Error('no body for the form of class ' + form)
  }

  get cls (): RobotClass { return this.deck.classOf(this.form) }

  /** Its frame by its heading. */
  turned (): void {
    if (this.turnsFrame) this.frameTurn = this.cls.frameFor(this.heading)
  }

  // Following the droid and firing for it; the form lost, it explodes from its next turn
  * life (): Turns {
    this.frameBase = this.cls.frameBase
    if (LEGS[this.form]) this.animate(LEGS[this.form])
    let lost = false
    for (;;) {
      if (this.droid.ending) lost = true
      else {
        this.follow()
        // Its legs walk by the animation begun above
        if (LEGS[this.form]) (this.frames as Frames).whileMoving((this.droid.vx | this.droid.vy) !== 0)
      }
      if (FIRES[this.form]) {
        const n = (this.counter << 16) >> 16
        if (n > 0) this.counter = n - 1
        if (n === 0 && !this.hidden) this.turretFires()
      }
      yield
      if (lost) return yield * this.explode()
    }
  }

  // Over the droid, its aim the droid's facing, turning toward it at the form's rate
  follow (): void {
    const d = this.droid
    this.aim = d.facing
    this.px = d.px - CENTRE
    this.py = d.py - CENTRE
    if (this.droid.voyager.player.form === 0) return
    const h = this.deck.geometry.stepToward(this.aim, this.heading, this.cls.turn)
    this.heading = h & 0xffff
    this.facing = this.heading
  }

  // The droid asked its form to fire: a shot of the form's weapon along the body's heading
  turretFires (): void {
    if (!this.droid.turretFires) return
    this.droid.turretFires = false
    const cls = this.cls
    if (!cls.weapon) return
    const heading = this.heading
    const direction = ((heading + HALF_WAY) & WAYS) >>> 3
    const [across, down] = this.deck.weapons.place(cls.shotPlaces, direction)
    this.deck.things.addAfter(this, new Shot({
      weapon: cls.weapon & 0x7fff,
      direction: direction >>> 2,
      shooter: this,
      robots: false,
      deck: this.deck,
      x: (((across + this.px) & 0xffff) << 16) | 0,
      y: (((down + this.py) & 0xffff) << 16) | 0,
      vx: this.droid.vx,
      vy: this.droid.vy,
      heading,
      aim: (heading & 0xff00) | ((heading + cls.aimOffset) & 0xff)
    }))
    this.counter = cls.fireDelay
    if (RECOIL[this.form]) this.animate(RECOIL[this.form])
    if (cls.fireSound) this.deck.sound(this, cls.fireSound)
    this.deck.shotFired = true
    this.droid.voyager.player.shotsFired = this.droid.voyager.player.shotsFired + 1
  }

  // The form lost: the droid no longer ending, the body exploding where it is
  * explode (): Turns {
    this.droid.ending = false
    this.robots = false
    yield * this.deck.explosion(this)
  }
}
