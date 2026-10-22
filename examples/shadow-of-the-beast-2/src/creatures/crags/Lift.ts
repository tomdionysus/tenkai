import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The lift that carries the warder and the prisoner (group 1's first, slot 0, $C95A; unseen; the lift itself is the
 * sprite object): after a wait it nudges the object, the warder and the prisoner up and left a pixel every NUDGE_WAIT
 * frames NUDGES times, then every frame for RISE frames, and sends them off, gone for good; and at once when the
 * camera comes to GONE_AT, or to GONE_AT_LOW below GONE_BELOW.
 */
export class Lift extends CragsKind {
  static readonly WAIT = 56
  static readonly NUDGES = 40
  static readonly NUDGE_WAIT = 25
  static readonly RISE = 64
  static readonly GONE_AT = 14510
  static readonly GONE_AT_LOW = 14140
  static readonly GONE_BELOW = 16384
  /** The warder's slot and the prisoner's */
  static readonly WARDER_SLOT = 1
  static readonly PRISONER_SLOT = 2

  life (): Turns { return this.carrying() }

  * carrying (): Turns {
    this.c.countB = Lift.WAIT
    do {
      this.watch()
      yield
    } while (--this.c.countB !== 0)
    this.c.countA = Lift.NUDGES
    do {
      this.c.countB = Lift.NUDGE_WAIT
      do {
        this.watch()
        yield
      } while (--this.c.countB !== 0)
      this.nudge()
    } while (--this.c.countA !== 0)
    this.c.countA = Lift.RISE
    do {
      this.nudge()
      this.watch()
      yield
    } while (--this.c.countA !== 0)
    this.rise()
    this.kill()
  }

  /** The look ($C9DE): with the camera there, they rise, this gone for good at once. */
  watch (): void {
    const cx = this.camera.x
    if (cx !== Lift.GONE_AT && !(cx === Lift.GONE_AT_LOW && signed(this.camera.y) > Lift.GONE_BELOW)) return
    this.rise()
    this.become(this.dead())
  }

  /** A nudge up and left ($C99A): the object, the warder, and the prisoner when there. */
  nudge (): void {
    this.world.thing.x -= 1
    this.world.thing.y -= 1
    for (const n of [Lift.WARDER_SLOT, Lift.PRISONER_SLOT]) {
      if (n === Lift.PRISONER_SLOT && !this.slot(n).used) return
      this.slot(n).x -= 1
      this.slot(n).y -= 1
    }
  }

  /** They rise ($C9BE): the object gone, the warder and the prisoner gone for good. */
  rise (): void {
    this.world.thing.script = CragsKind.THING_GONE
    this.sendTo(Lift.WARDER_SLOT, (k) => k.dead())
    this.sendTo(Lift.PRISONER_SLOT, (k) => k.dead())
  }
}
