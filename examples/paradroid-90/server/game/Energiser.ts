// An energiser: touched by a body it glows and charges what touches it (the droid a point of energy a pass, a robot
// two), until nothing does; shot, it bursts (a robots' shot to what is against it for ten frames) and is gone for the
// ship.

import { Fixture } from './Fixture.ts'
import { Glow } from './Glow.ts'
import type { Turns } from './types.ts'
import type { WatchingKind } from './FurnitureMaker.ts'

const SHOTS = 0x3e0 // shots of either side and their weights
const CHARGING = 0x1000 // its contact kind while it charges
const ROBOTS_SHOT = 0x100
const BURST_BOX = 32
const BURST_PASSES = 11 // its burst's ten frames, then gone
const BURSTING = 'energiserBursting'
const CHARGE_SOUND = 49
const BURST_SOUND = 100

export class Energiser extends Fixture {
  declare kind: WatchingKind
  declare state?: 'charging' | 'idle' | 'bursting'
  declare glow?: Glow

  touched (kinds: number): void {
    if (this.state === 'charging') return
    this.become(kinds & SHOTS ? this.burst() : this.charge())
  }

  // Charging what touches it, while anything does
  * charge (): Turns {
    this.state = 'charging'
    this.glow = this.deck.things.addAfter(this, new Glow({ energiser: this }))
    this.deck.contacts.give(this, CHARGING, this.kind.box)
    for (;;) {
      if (this.contacts & SHOTS) return yield * this.burst()
      this.deck.sound(this, CHARGE_SOUND)
      this.toScreen()
      yield
      if (!(this.contacts & (this.kind.watch))) break
    }
    // Nothing touching: the glow closes
    this.ending = true
    this.watching = 0
    this.toScreen()
    yield
    this.ending = false
    this.state = 'idle'
    this.deck.contacts.give(this, 0, this.kind.box)
    this.watching = this.kind.watch
    yield * this.idle()
  }

  // Shot: gone for the ship, a burst that hurts what is against it, then its overlays lifted
  * burst (): Turns {
    this.state = 'bursting'
    this.deck.done(this.entry)
    this.watching = 0
    this.deck.contacts.give(this, ROBOTS_SHOT, BURST_BOX)
    this.deck.sound(this, BURST_SOUND)
    this.animate(BURSTING)
    yield * this.wait(BURST_PASSES)
    this.liftOverlays()
    if (this.group) this.deck.groups.release(this.group)
    this.group = null
    this.ending = true
  }
}
