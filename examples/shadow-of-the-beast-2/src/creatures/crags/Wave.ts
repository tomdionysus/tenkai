import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The wave along the ground of the giant's blow (spawned by its swing into slot 0, $B946; the script at $B972): it
 * runs out to the right in STEPS steps of STEP, widening by a frame each time and set back by the widening, then runs
 * back narrowing again, and goes.
 */
export class Wave extends CragsKind {
  static readonly STEP = 8
  static readonly STEPS = 4
  /** The run: the frame to show first (none for the one it has), how far to set it back for the frame, and the step */
  static readonly RUN: Array<[string | null, number, number]> = [
    [null, 0, Wave.STEP], ['wave-1', -32, Wave.STEP], ['wave-2', -32, Wave.STEP], ['wave-3', -32, Wave.STEP],
    [null, 0, -Wave.STEP], ['wave-2', 32, -Wave.STEP], ['wave-1', 32, -Wave.STEP], ['wave-0', 32, -Wave.STEP]
  ]

  life (): Turns { return this.running() }

  * running (): Turns {
    yield
    for (const [frame, back, step] of Wave.RUN) {
      if (frame) this.show(frame)
      this.c.x += back
      this.c.countB = Wave.STEPS
      do {
        this.c.x += step
        yield
      } while (--this.c.countB !== 0)
    }
    this.vanish()
  }
}
