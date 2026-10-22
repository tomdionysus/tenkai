import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The priest's missile (spawned into slot 1, $C792; the script at $C7BE): it spins through its frames, each after a
 * curve of CURVE frames down and left and with its own move, then is spent; touching the hero it is spent at once.
 */
export class Missile extends CragsKind {
  /** A curve: CURVE frames, each a move of CURVE_STEP after the frame */
  static readonly CURVE = 3
  static readonly CURVE_STEP: [number, number] = [-4, 3]
  /** Each next frame with its move */
  static readonly SPIN: Array<[string, number, number]> = [['missile-1', 2, 2], ['missile-2', -2, -2], ['missile-3', -2, -2], ['missile-0', 2, 2], ['missile-1', 2, 2]]

  touched (): Turns { return this.spent() }

  * life (): Turns {
    yield * this.curving()
    for (const [frame, dx, dy] of Missile.SPIN) {
      this.show(frame)
      this.c.x += dx
      this.c.y += dy
      yield * this.curving()
    }
    yield * this.spent()
  }

  /** A curve ($C808). */
  * curving (): Turns {
    this.c.countB = Missile.CURVE
    do {
      yield
      this.c.x += Missile.CURVE_STEP[0]
      this.c.y += Missile.CURVE_STEP[1]
    } while (--this.c.countB !== 0)
  }
}
