import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import { Points } from './Points.ts'

/**
 * What the mount's eggs and the hatchlings share: how one is struck down or touches the hero (up in smoke, its points
 * left only when struck), and how one landed sinks into the ground.
 */
export abstract class Hatched extends KaramoonKind {
  /** An egg's frames are this wide (bytes); a hatchling's smoke is SMOKE_BACK back and up from it */
  static readonly WIDE = 4
  static readonly SMOKE_BACK = 8
  /** Sinking: SINK_WAIT frames a frame, dropping by SINK_DROPS */
  static readonly SINK_WAIT = 3
  static readonly SINK_DROPS = [8, 1, 1]

  die (): Turns { return this.smoked(true) }

  touched (): Turns { return this.smoked(false) }

  /** Up in smoke ($C76E struck, $C7A4 touched): harmless and unhittable; a hatchling's smoke back and up from it;
   * the points left when struck; the smoke's steps on counter B with waits on A; gone. */
  * smoked (struck: boolean): Turns {
    this.touches(false)
    this.c.mode = -1
    this.c.energy = 0
    if (this.c.w !== Hatched.WIDE) {
      this.c.x -= Hatched.SMOKE_BACK
      this.c.y -= Hatched.SMOKE_BACK
    }
    if (struck) this.spawn(Points.SLOT, 'points-32')
    this.smokeStart()
    yield * this.smoking('countB', 'countA')
    this.vanish()
  }

  /** Sinking into the ground where it landed ($C4B4): SINK_WAIT frames each, three ever flatter frames, dropping;
   * gone. */
  * sinking (): Turns {
    for (let n = 0; n < Hatched.SINK_DROPS.length; n++) {
      yield * this.waitB(Hatched.SINK_WAIT)
      this.show('hatchling-sink-' + n)
      this.c.y += Hatched.SINK_DROPS[n]
    }
    yield * this.waitB(Hatched.SINK_WAIT)
    this.vanish()
  }
}
