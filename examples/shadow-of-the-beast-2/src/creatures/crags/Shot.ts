import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * A climber's shot (spawned three at a time, $B35A to $B3B2 flying right and $B4A2 to $B4FA flying left; the
 * scripts at $B3DE to $B402 and $B526 to $B54A, told apart only by their scripts, so six kinds): it flies its way,
 * up, level or down, STEP a frame for FLIGHT frames, and goes.
 */
export abstract class Shot extends CragsKind {
  static readonly STEP = 4
  static readonly FLIGHT = 30

  /** Its way: across, and up or down */
  abstract readonly way: [number, number]

  life (): Turns { return this.flying() }

  * flying (): Turns {
    this.c.countB = Shot.FLIGHT
    do {
      this.c.x += this.way[0]
      this.c.y += this.way[1]
      yield
    } while (--this.c.countB !== 0)
    this.vanish()
  }
}

export class ShotRightUp extends Shot {
  readonly way: [number, number] = [Shot.STEP, -Shot.STEP]
}

export class ShotRight extends Shot {
  readonly way: [number, number] = [Shot.STEP, 0]
}

export class ShotRightDown extends Shot {
  readonly way: [number, number] = [Shot.STEP, Shot.STEP]
}

export class ShotLeftUp extends Shot {
  readonly way: [number, number] = [-Shot.STEP, -Shot.STEP]
}

export class ShotLeft extends Shot {
  readonly way: [number, number] = [-Shot.STEP, 0]
}

export class ShotLeftDown extends Shot {
  readonly way: [number, number] = [-Shot.STEP, Shot.STEP]
}
