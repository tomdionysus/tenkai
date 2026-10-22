import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'
import type { Steps } from './CragsKind.ts'

/**
 * A flame along the opening gate (spawned by the gate into slots 11 and 10, $BF04; the script at $BF30): it
 * flickers, out of sight every other frame and creeping up and left, through its six frames growing, and goes.
 */
export class Flame extends CragsKind {
  /** A flicker ($BF7C): a frame, then the moves out of sight and back a frame each, and the last back */
  static readonly FLICKERING: Steps = [[1, 0, 3000], [1, 0, -3000], [1, -1, 2999], [1, 0, -3000], [1, 0, 3000], [1, 0, -3000], [1, -1, 2999]]
  static readonly FLICKER_END = -3000
  /** Each next frame with its move */
  static readonly GROWING: Array<[string, number, number]> = [['flame-1', 0, -1], ['flame-2', 0, -1], ['flame-3', 0, -2], ['flame-4', -8, -2], ['flame-5', 0, -3]]

  life (): Turns { return this.flaming() }

  * flaming (): Turns {
    yield * this.flickering()
    for (const [frame, dx, dy] of Flame.GROWING) {
      this.show(frame)
      this.c.x += dx
      this.c.y += dy
      yield * this.flickering()
    }
    this.vanish()
  }

  * flickering (): Turns {
    yield
    yield * this.flight(Flame.FLICKERING)
    this.c.y += Flame.FLICKER_END
  }
}
