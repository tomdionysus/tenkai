import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import { Mount } from './Mount.ts'
import type { Way } from './Mount.ts'

/**
 * The mount's rider (groups 5 and 6, slot 2, $C0D8): it rides along with the mount, bobbing as it does; while the
 * mount rears it hides below the screen, and in the ground's upper part it throws a spear as it comes back up (the
 * mount tells it both). Struck down, the mount falls with it.
 */
export class Rider extends KaramoonKind {
  static readonly MOUNT_SLOT = 1
  /** Its seat: forward of the mount's x by this facing right, back facing left */
  static readonly SEAT = 16
  /** Hiding while the mount rears: down by HIDE_DROP, HIDE_WAIT frames, up by HIDE_RISE (two lines lower each time,
   * as the original has it) */
  static readonly HIDE_DROP = 2002
  static readonly HIDE_WAIT = 16
  static readonly HIDE_RISE = 2000
  /** Throwing: up by HIDE_RISE, the throw's frame THROW_WAIT frames */
  static readonly THROW_WAIT = 10

  life (): Turns { return this.riding('right') }

  die (): Turns { return this.dying() }

  /** Riding one way ($C0D8, $C16C): its frame, its seat, then along with the mount. */
  * riding (way: Way): Turns {
    this.show('rider-' + way)
    this.c.x += way === 'right' ? Rider.SEAT : -Rider.SEAT
    yield * this.bobbing(way)
  }

  /** The mount's walk ($C0E4, $C178): a bob and STEPS steps a frame of it. */
  * bobbing (way: Way): Turns {
    for (;;) {
      for (const bob of Mount.BOB) {
        this.c.y += bob
        yield * this.steps(way)
      }
    }
  }

  /** The last steps of the walk's cycle ($C158, $C1EC), then the walk again. */
  * tail (way: Way): Turns {
    yield * this.steps(way)
    yield * this.bobbing(way)
  }

  * steps (way: Way): Turns {
    this.c.countB = Mount.STEPS
    do {
      this.c.x += way === 'right' ? Mount.STRIDE : -Mount.STRIDE
      yield
    } while (--this.c.countB !== 0)
  }

  /** Hiding ($C372, $C3A8): down out of sight while the mount rears, then back up. */
  * hiding (way: Way): Turns {
    this.c.countB = 0
    this.c.y += Rider.HIDE_DROP
    yield * this.waitB(Rider.HIDE_WAIT)
    this.c.y -= Rider.HIDE_RISE
    yield * this.tail(way)
  }

  /** Throwing ($C38A, $C3C0): up from hiding, the throw's frame for THROW_WAIT frames, then riding on. */
  * throwing (way: Way): Turns {
    this.c.countB = 0
    this.c.y -= Rider.HIDE_RISE
    this.show('rider-throw-' + way)
    yield * this.waitB(Rider.THROW_WAIT)
    this.show('rider-' + way)
    yield * this.tail(way)
  }

  /** Struck down ($C9F0, $CA1E): the mount falls with it; gone. */
  * dying (): Turns {
    const m = this.slot(Rider.MOUNT_SLOT)
    if (m.kind instanceof Mount) this.creatures.send(m, m.kind.die())
    this.vanish()
  }
}
