import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Steps } from './CragsKind.ts'

/**
 * A pillar of the bridge's pair (group 5, slots 0 and 2, $BAEE): it waits far above the bridge until its plank
 * tips, then drops onto the bridge and settles with a bounce; with the camera at the bridge's west end it rises
 * again and is far above once more. Struck down it goes up in three puffs of smoke, and after a wait drops again
 * from where it was.
 */
export class Pillar extends CragsKind {
  /** The drop ($BAF4): down by DROP into sight, then the bounce step by step, a line up and BOUNCE_HOLD frames, and
   * the last two lines down */
  static readonly DROP = 3004
  static readonly BOUNCE: Steps = [
    [1, 0, 4], [1, 0, 5], [1, 0, 5], [1, 0, 6], [1, 0, 7], [6, 0, 8], [1, 0, 0], [1, 0, -3], [1, 0, -2], [1, 0, -1],
    [1, 0, 0], [1, 0, 1], [1, 0, 1], [1, 0, 2], [1, 0, 2], [1, 0, 0], [1, 0, -2]
  ]
  static readonly BOUNCE_HOLD = 3
  static readonly BOUNCE_END: Steps = [[1, 0, 1]]
  static readonly LAST_LINES = 2
  /** The rise ($BB98): step by step, then far above at HOME */
  static readonly RISE: Steps = [[5, 0, -1], [4, 0, -2], [3, 0, -3], [1, 0, -4], [1, 0, -4], [10, 0, -5]]
  static readonly HOME = 13561
  /** Struck down ($BCF8): its smokes' slots, up by STRUCK_UP (DROP above where it stood), its damage and energy
   * again, and STRUCK_WAIT frames before the drop */
  static readonly SMOKE_SLOTS = [5, 6, 7]
  static readonly STRUCK_UP = 3079
  static readonly DAMAGE = 2
  static readonly ENERGY = 10
  static readonly STRUCK_WAIT = 25

  /** Waiting far above. */
  life (): Turns { return this.idle() }

  die (): Turns { return this.dying() }

  /** The drop onto the bridge ($BAF4). */
  * dropping (): Turns {
    this.c.y += Pillar.DROP
    yield
    yield * this.flight(Pillar.BOUNCE)
    this.c.y -= 1
    yield * this.waitB(Pillar.BOUNCE_HOLD)
    yield * this.flight(Pillar.BOUNCE_END)
    this.c.y += Pillar.LAST_LINES
    yield * this.idle()
  }

  /** The rise ($BB98), then far above again ($BBF0). */
  * rising (): Turns {
    yield * this.flight(Pillar.RISE)
    this.c.y = Pillar.HOME
    yield * this.idle()
  }

  /** Struck down ($BCF8): its smokes, itself up out of sight and whole again, no walls, and after a wait the drop. */
  * dying (): Turns {
    Pillar.SMOKE_SLOTS.forEach((slot, n) => this.spawn(slot, 'pillar-smoke-' + n))
    this.c.y -= Pillar.STRUCK_UP
    this.c.damage = Pillar.DAMAGE
    this.c.energy = Pillar.ENERGY
    this.world.clearWall('left')
    this.world.clearWall('right')
    this.c.countB = 0
    yield * this.waitB(Pillar.STRUCK_WAIT)
    yield * this.dropping()
  }
}
