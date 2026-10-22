import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * A pygmy's spear ($D884 thrown left, $D9A0 right; spawned $D858 and $D974): thrown with a sound, it flies STRIDE a
 * frame its way for FLIGHT frames and goes; touching the hero it is spent.
 */
export class PygmySpear extends KaramoonKind {
  static readonly STRIDE = 6
  static readonly FLIGHT = 64

  touched (): Turns { return this.spent() }

  * life (): Turns {
    this.world.sound(KaramoonKind.THROW_SOUND)
    this.c.flag = 1
    const dx = this.shows('pygmy-spear-right') ? PygmySpear.STRIDE : -PygmySpear.STRIDE
    this.c.countB = PygmySpear.FLIGHT
    do {
      yield
      this.c.x += dx
    } while (--this.c.countB !== 0)
    this.vanish()
  }
}
