import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The points a creature leaves struck down ($C6C0 16 for a flapper, $D1C0 80 for a swooper): scored, the number
 * rises a line every other frame for a while, then goes.
 */
export class Points extends CragsKind {
  /** What each scores, by the number it shows */
  static readonly SCORES: Record<string, number> = { 'points-16': 16, 'points-80': 80 }
  static readonly RISES = 40

  /** What it scores. */
  get points (): number { return Points.SCORES[this.frameName() ?? ''] ?? 0 }

  * life (): Turns {
    this.world.score(this.points)
    this.c.countB = Points.RISES
    do {
      this.c.y -= 1
      yield
      yield
    } while (--this.c.countB !== 0)
    this.vanish()
  }
}
