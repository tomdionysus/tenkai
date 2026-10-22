import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The points a creature leaves struck down ($BCAA, $C802, $CF66: 16 for a bat, 32 for a hatchling, 37 for a spore):
 * scored, the number rises a line every other frame for a while, then goes.
 */
export class Points extends KaramoonKind {
  /** The slot the points are spawned into */
  static readonly SLOT = 11
  /** What each scores, by the number it shows */
  static readonly SCORES: Record<string, number> = { 'points-16': 16, 'points-32': 32, 'points-37': 37 }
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
