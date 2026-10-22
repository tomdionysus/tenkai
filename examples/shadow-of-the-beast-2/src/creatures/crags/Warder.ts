import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { Priest } from './Priest.ts'
import { Prisoner } from './Prisoner.ts'

/**
 * The warder on the lift with the prisoner (group 1's second, slot 1, $CA00): after a wait he walks down and across
 * to the prisoner, drops the boulder (the sprite object) from above and sets the prisoner pleading; then he shuffles
 * through his frames, and by chance, with the camera far enough east and the slot for it free, throws a pod that
 * bursts into flyers. Struck down he sends the lift off (its object gone, the lift gone for good, the prisoner
 * falling free) and his spirit rises.
 */
export class Warder extends Priest {
  static readonly WAIT = 20
  /** The walk to the prisoner: cycles, steps a frame of the diagonal STEP */
  static readonly TO_CYCLES = 2
  static readonly TO_STEPS = 3
  static readonly STEP: [number, number] = [3, 3]
  /** The shuffle ($CA60): his frames up and down, SHUFFLE_WAIT frames each */
  static readonly SHUFFLE_WAIT = 3
  /** A throw ($CA92): the camera past THROWS_PAST, the pod's slot free, one chance in POD_CHANCE + 1; POD_HOLD
   * frames */
  static readonly THROWS_PAST = 14206
  static readonly POD_SLOT = 3
  static readonly POD_CHANCE = 3
  static readonly POD_HOLD = 10
  /** The lift's slot and the prisoner's; struck down, over and down by STRUCK_TO */
  static readonly LIFT_SLOT = 0
  static readonly PRISONER_SLOT = 2
  static readonly STRUCK_TO: [number, number] = [10, 8]

  life (): Turns { return this.warding() }

  * warding (): Turns {
    yield * this.waitB(Warder.WAIT)
    yield * this.walking(Warder.TO_CYCLES, Warder.TO_STEPS, ...Warder.STEP)
    this.world.startThing('boulder', this.c.x, this.c.y)
    this.sendTo(Warder.PRISONER_SLOT, (k) => k instanceof Prisoner ? k.pleading() : null)
    yield * this.shuffling()
  }

  die (): Turns { return this.dying() }

  /** The shuffle ($CA60): up through his frames and down again, then a look whether to throw. */
  * shuffling (): Turns {
    for (;;) {
      this.c.countB = 3
      do {
        this.show('man-walk-' + (4 - this.c.countB))
        yield * this.waitA(Warder.SHUFFLE_WAIT)
      } while (--this.c.countB !== 0)
      this.c.countB = 3
      do {
        this.show('man-walk-' + (this.c.countB - 1))
        yield * this.waitA(Warder.SHUFFLE_WAIT)
      } while (--this.c.countB !== 0)
      this.aim()
    }
  }

  /** The look ($CA92). */
  aim (): void {
    if (signed(this.camera.x) <= Warder.THROWS_PAST || this.slot(Warder.POD_SLOT).used) return
    if ((this.random() & Warder.POD_CHANCE) === 0) this.become(this.throwingPod())
  }

  /** A throw ($CAB0): the pod into its slot, then the shuffle again. */
  * throwingPod (): Turns {
    this.show('man-walk-4')
    this.spawn(Warder.POD_SLOT, 'pod')
    yield * this.waitB(Warder.POD_HOLD)
    this.show('man-walk-0')
    yield * this.shuffling()
  }

  /** Struck down ($CCAE, $CCBC): the lift sent off, and his spirit rising from over and down. */
  * dying (): Turns {
    this.world.thing.script = Warder.THING_GONE
    this.sendTo(Warder.LIFT_SLOT, (k) => k.dead())
    this.sendTo(Warder.PRISONER_SLOT, (k) => k instanceof Prisoner ? k.falling() : null)
    this.c.x += Warder.STRUCK_TO[0]
    this.c.y += Warder.STRUCK_TO[1]
    this.c.y += Priest.STRUCK_DOWN
    yield * this.passing()
    this.kill()
  }
}
