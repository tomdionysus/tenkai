import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The bonus the mount and the behemoth leave struck down (spawned by their deaths above the screen, $C8CC): after a
 * wait it is scored and comes down into sight, grows through its frames, blinks a while, shrinks again and goes.
 */
export class Bonus extends KaramoonKind {
  static readonly WAIT = 20
  static readonly SCORE = 512
  /** How far above the screen it waits, and comes down from */
  static readonly ABOVE = 2000
  /** Growing and shrinking: each frame with the lines it moves by, STEP frames apart */
  static readonly STEP = 3
  static readonly GROWING: Array<[number, number]> = [[1, -2], [2, -2], [3, -1], [4, 1], [5, -1], [6, -2], [7, 0], [8, 1], [9, 2]]
  static readonly SHRINKING: Array<[number, number]> = [[8, -2], [7, -1], [6, 0], [5, 2], [4, 1], [3, -1], [2, 1], [1, 2], [0, 2]]
  /** Grown, it holds, then blinks: BLINKS times out of sight and back, BLINK frames each; then AFTER_BLINKS more */
  static readonly HOLD = 12
  static readonly BLINKS = 8
  static readonly BLINK = 3
  static readonly AFTER_BLINKS = 9

  life (): Turns { return this.showing() }

  * showing (): Turns {
    yield * this.waitB(Bonus.WAIT)
    this.world.score(Bonus.SCORE)
    this.c.y += Bonus.ABOVE
    for (const [frame, move] of Bonus.GROWING) {
      yield * this.waitB(Bonus.STEP)
      this.show('bonus-' + frame)
      this.c.y += move
    }
    yield * this.waitB(Bonus.HOLD)
    this.c.countA = Bonus.BLINKS
    do {
      this.c.y -= Bonus.ABOVE
      yield * this.waitB(Bonus.BLINK)
      this.c.y += Bonus.ABOVE
      yield * this.waitB(Bonus.BLINK)
    } while (--this.c.countA !== 0)
    yield * this.waitB(Bonus.AFTER_BLINKS)
    for (const [frame, move] of Bonus.SHRINKING) {
      this.show('bonus-' + frame)
      this.c.y += move
      yield * this.waitB(Bonus.STEP)
    }
    this.vanish()
  }
}
