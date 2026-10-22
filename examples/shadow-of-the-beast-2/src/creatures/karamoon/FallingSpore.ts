import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import type { Steps } from './KaramoonKind.ts'
import { Points } from './Points.ts'

/**
 * The spores that fall over the lurkers' ground (group 4, slots 4 and 6 falling left, $D1EC and $D1E8, and slot 5
 * falling right, $D32A): each starts at the top of the screen at one of four places by chance and falls in a long
 * arc, growing, harmful from its third frame; at the arc's end, touching the hero or struck (its points left), it
 * bursts, drops out of sight, and starts again. The one in slot 6 waits before its first fall, those falling left
 * before each.
 */
export class FallingSpore extends KaramoonKind {
  static readonly DAMAGE = 6
  /** The slots: the one that waits first, and the one falling right */
  static readonly WAITS_FIRST = 6
  static readonly RIGHT = 5
  static readonly FIRST_WAIT = 30
  static readonly WAIT = 5
  /** Where each starts: one of four places by chance, for its way */
  static readonly PLACES_LEFT: Array<[number, number]> = [[16440, 16312], [16248, 16312], [16082, 16312], [15888, 16312]]
  static readonly PLACES_RIGHT: Array<[number, number]> = [[16504, 16312], [16354, 16312], [16160, 16312], [16006, 16312]]
  /** The arc, by the frames it grows through: so many frames of each move (x times its way) */
  static readonly ARC: Steps[] = [
    [[1, 1, -5], [1, 1, -4], [1, 1, -4], [3, 1, -3], [4, 1, -2], [1, 1, -1]],
    [[4, 1, -1], [5, 1, 0], [1, 1, 1], [1, 1, 1]],
    [[3, 1, 1], [4, 1, 2], [3, 1, 3], [1, 1, 4]],
    [[1, 1, 4], [10, 1, 5]],
    [[15, 1, 5]]
  ]
  static readonly ARMED = 2
  static readonly BURST_BACK = 8
  /** How far it drops out of sight after bursting */
  static readonly BELOW = 1000

  get way (): number { return this.slotNumber === FallingSpore.RIGHT ? 1 : -1 }

  /** Falling over and over ($D1EC, $D32A; $D1D0 and $D312 place it). */
  * life (again = false): Turns {
    if (!again && this.slotNumber === FallingSpore.WAITS_FIRST) yield * this.waitB(FallingSpore.FIRST_WAIT)
    for (;;) {
      if (this.way < 0) yield * this.waitB(FallingSpore.WAIT)
      const [x, y] = (this.way < 0 ? FallingSpore.PLACES_LEFT : FallingSpore.PLACES_RIGHT)[this.random() & 3]
      this.c.x = x
      this.c.y = y
      this.show('spore-0')
      this.c.damage = 0
      this.touches(false)
      this.c.energy = 1
      this.c.mode = 0
      for (let frame = 0; frame < FallingSpore.ARC.length; frame++) {
        if (frame > 0) this.show('spore-' + frame)
        if (frame === FallingSpore.ARMED) {
          this.c.damage = FallingSpore.DAMAGE
          this.touches(() => this.bursting())
        }
        yield * this.flight(FallingSpore.ARC[frame].map(([frames, dx, dy]) => [frames, dx * this.way, dy]))
      }
      this.touches(true)
      yield * this.bursting()
    }
  }

  die (): Turns { return this.dying() }

  touched (): Turns { return this.bursting() }

  /** Struck ($CF26, $CF30): its points left, then the burst. */
  * dying (): Turns {
    this.spawn(Points.SLOT, 'points-37')
    yield * this.bursting()
  }

  /** Bursting ($D2EE, $D428): back and up a little, the burst, out of sight below, and again from the top. */
  * bursting (): Turns {
    this.c.x -= FallingSpore.BURST_BACK
    this.c.y -= FallingSpore.BURST_BACK
    yield * this.burst()
    this.c.y += FallingSpore.BELOW
    this.become(this.life(true))
  }
}
