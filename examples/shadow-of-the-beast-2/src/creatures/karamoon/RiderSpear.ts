import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The rider's spear ($C2EC thrown right, $C312 left; spawned $C294 and $C2C0): thrown with a sound, it flies STRIDE
 * a frame its way until it is FAR from the camera going right, or within NEAR going left, where it goes.
 */
export class RiderSpear extends KaramoonKind {
  static readonly STRIDE = 5
  static readonly FAR = 544
  static readonly NEAR = 188

  /** Whether it was thrown right. */
  get right (): boolean { return this.shows('rider-spear-right') }

  /** Flying ($C2F0, $C316; $C300, $C326). */
  * life (): Turns {
    this.world.sound(KaramoonKind.THROW_SOUND)
    const right = this.right
    for (;;) {
      this.c.x += right ? RiderSpear.STRIDE : -RiderSpear.STRIDE
      const d = this.fromCamera
      if (right ? d >= RiderSpear.FAR : d <= RiderSpear.NEAR) this.become(this.gone())
      yield
    }
  }
}
