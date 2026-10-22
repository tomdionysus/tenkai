import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The giant's ball (spawned by its swing into slot 1, $B8F8; the script at $B924): it flies out STEP a frame for
 * REACH frames and back the same, and goes.
 */
export class Ball extends CragsKind {
  static readonly STEP = 8
  static readonly REACH = 17

  life (): Turns { return this.swinging() }

  * swinging (): Turns {
    this.c.countB = Ball.REACH
    do {
      this.c.x += Ball.STEP
      yield
    } while (--this.c.countB !== 0)
    this.c.countB = Ball.REACH
    do {
      this.c.x -= Ball.STEP
      yield
    } while (--this.c.countB !== 0)
    this.vanish()
  }
}
