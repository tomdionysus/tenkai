import type { Turns } from '../Kind.ts'
import { Hatched } from './Hatched.ts'

/** A hatchling's path: its speed across, and the lines it drops by each frame. */
export interface Path {
  speed: number
  drops: number[]
}

/**
 * The hatchlings that fly from the fallen mount (spawned by its death, $CC02; the mount itself one of them): each
 * follows its own path of rises and drops at its own speed across, from the table at $CB5C, and where the path ends
 * it lands and sinks into the ground.
 */
export class Hatchling extends Hatched {
  /** The slots the mount gives paths to, in the table's order */
  static readonly PATH_SLOTS = [0, 1, 2, 5, 6, 7, 8, 9]
  /** The arc every path has in it ($CBDB) */
  static readonly ARC = [-4, -4, -3, -3, -3, -2, -2, -2, -2, -1, -1, -1, -1, -1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4]
  /** The paths ($CB5C, $CB8C): a line's drops with the arc in it, and the speed across */
  static readonly PATHS: Path[] = [
    { speed: -3, drops: [-5, ...Hatchling.ARC, 5, 5] },
    { speed: -2, drops: [5, ...Hatchling.ARC, 5] },
    { speed: 2, drops: [-5, -5, -5, -5, ...Hatchling.ARC, 5, 5, 5, 5, 5, 5, 5, 5, 5, 3] },
    { speed: 1, drops: [...Hatchling.ARC, 5, 5, 5] },
    { speed: -2, drops: [-5, -5, -5, ...Hatchling.ARC, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4] },
    { speed: 2, drops: [...Hatchling.ARC, 5, 5, 5, 5, 5, 5, 5, 5, 3] },
    { speed: 3, drops: [...Hatchling.ARC, 1] },
    { speed: -1, drops: [-5, -5, -5, ...Hatchling.ARC, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 1] }
  ]
  /** Landed ($CC80): back and down by this */
  static readonly LANDING: [number, number] = [-8, 5]

  /** Its path, how far along it it is, and its speed */
  declare drops: number[]
  declare at: number
  declare speed: number

  constructor (...args: ConstructorParameters<typeof Hatched>) {
    super(...args)
    this.drops = []
    this.at = 0
    this.speed = 0
  }

  /** Given the nth path of the table ($CC0C). */
  follow (n: number): void {
    this.drops = Hatchling.PATHS[n].drops
    this.speed = Hatchling.PATHS[n].speed
    this.at = 0
  }

  life (): Turns { return this.flying() }

  /** Along its path ($CC02, $CC40): a frame still first; then each frame across by its speed and down by the path's
   * next drop; at the path's end, landed and sinking. */
  * flying (): Turns {
    for (;;) {
      yield
      this.c.x += this.speed
      const drop = this.drops[this.at++]
      if (drop === undefined) this.become(this.landing())
      this.c.y += drop
    }
  }

  * landing (): Turns {
    this.show('hatchling-landed')
    this.c.x += Hatchling.LANDING[0]
    this.c.y += Hatchling.LANDING[1]
    yield * this.sinking()
  }
}
