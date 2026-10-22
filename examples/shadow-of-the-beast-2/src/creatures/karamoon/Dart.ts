import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The warrior's darts (spawned into slot 5, $E208 thrown right and $E2B8 left; the scripts at $E234 and $E2E4, told
 * apart only by their scripts, so two kinds): thrown with a sound, one flies STEP across its way and down a frame for
 * FLIGHT frames and goes; touching the hero it is spent.
 */
export abstract class Dart extends KaramoonKind {
  static readonly STEP = 5
  static readonly FLIGHT = 35

  /** Its way across: 1 right, -1 left */
  abstract readonly way: number

  touched (): Turns { return this.spent() }

  * life (): Turns {
    this.world.sound(KaramoonKind.THROW_SOUND)
    this.c.flag = 1
    this.c.countB = Dart.FLIGHT
    do {
      yield
      this.c.x += Dart.STEP * this.way
      this.c.y += Dart.STEP
    } while (--this.c.countB !== 0)
    this.vanish()
  }
}

export class DartRight extends Dart {
  readonly way = 1
}

export class DartLeft extends Dart {
  readonly way = -1
}
