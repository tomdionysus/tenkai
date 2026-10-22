import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { Flyer } from './Flyer.ts'

/**
 * The pod the warder throws (spawned into slot 3, $CAC6; the script at $CAF2): it flies down and right until it
 * reaches the ground, where it bursts into four flyers, itself the first of them along the first path; touching the
 * hero, as a pod or a flyer, it is spent in smoke.
 */
export class Pod extends Flyer {
  static readonly STEP: [number, number] = [3, 4]
  /** The ground: landed at LANDS_BELOW or lower, set at LANDED */
  static readonly LANDS_BELOW = 16369
  static readonly LANDED = 16384
  /** The flyers' slots (this one's path the first) and its damage as one */
  static readonly FLYER_SLOTS = [4, 5, 6]
  static readonly FLYER_DAMAGE = 1

  touched (): Turns { return this.spent() }

  * life (): Turns {
    for (;;) {
      this.c.x += Pod.STEP[0]
      this.c.y += Pod.STEP[1]
      this.landing()
      yield
    }
  }

  /** The look ($CB02): at the ground, set there and burst. */
  landing (): void {
    if (signed(this.c.y) < Pod.LANDS_BELOW) return
    this.c.y = Pod.LANDED
    this.become(this.bursting())
  }

  /** The burst ($CB16): a flyer itself, three more spawned, each given its path, then along its own. */
  * bursting (): Turns {
    this.show('flyer')
    Pod.FLYER_SLOTS.forEach((slot, n) => this.spawn(slot, 'flyer-' + n))
    this.c.damage = Pod.FLYER_DAMAGE
    const slots = [this.slotNumber, ...Pod.FLYER_SLOTS]
    slots.forEach((slot, n) => {
      const f = this.slot(slot).kind
      if (f instanceof Flyer) f.follow(n)
    })
    this.show('flyer')
    yield * this.flying()
  }
}
