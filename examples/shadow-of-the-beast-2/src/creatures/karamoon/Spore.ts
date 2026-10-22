import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import type { Steps } from './KaramoonKind.ts'
import { Points } from './Points.ts'

/**
 * A spore a lurker launches (spawned $CDF0 going left into slots 7 and 8, $D0D0 going right into 9 and 10; the
 * scripts at $CE1C and $D0FC): it flies off in an arc, growing, harmful from its third frame, and at the arc's end
 * bursts; touching the hero or struck (its points left) it bursts where it is.
 */
export class Spore extends KaramoonKind {
  static readonly DAMAGE = 6
  /** The arc, by the frames it grows through: so many frames of each move (x times its way) */
  static readonly ARC: Steps[] = [
    [[1, 2, -4], [3, 2, -3], [1, 2, -2], [1, 2, -2]],
    [[1, 2, -2], [1, 2, -2], [4, 2, -1]],
    [[1, 2, -1], [5, 2, 0]],
    [[5, 2, 1], [1, 2, 2]],
    [[3, 2, 2], [3, 2, 3], [2, 2, 4]]
  ]
  /** The frame from which it is harmful */
  static readonly ARMED = 2
  /** The burst is this far back and up from it */
  static readonly BURST_BACK = 8
  /** The slot the spores going left are spawned into last */
  static readonly LAST_LEFT = 8

  /** Its way: -1 left, 1 right, by its slot. */
  get way (): number { return this.slotNumber <= Spore.LAST_LEFT ? -1 : 1 }

  * life (): Turns {
    for (let frame = 0; frame < Spore.ARC.length; frame++) {
      if (frame > 0) this.show('spore-' + frame)
      if (frame === Spore.ARMED) {
        this.c.damage = Spore.DAMAGE
        this.touches(() => this.bursting())
      }
      yield * this.flight(Spore.ARC[frame].map(([frames, dx, dy]) => [frames, dx * this.way, dy]))
    }
    this.touches(true)
    yield * this.bursting()
  }

  die (): Turns { return this.dying() }

  touched (): Turns { return this.bursting() }

  /** Struck ($CF1C): its points left, then the burst. */
  * dying (): Turns {
    this.spawn(Points.SLOT, 'points-37')
    yield * this.bursting()
  }

  /** Bursting ($CEDE): back and up a little, the burst, gone. */
  * bursting (): Turns {
    this.c.x -= Spore.BURST_BACK
    this.c.y -= Spore.BURST_BACK
    yield * this.burst()
    this.vanish()
  }
}
