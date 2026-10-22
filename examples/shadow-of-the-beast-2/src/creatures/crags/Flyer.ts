import type { Turns } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/** A flyer's path: its speed across, and the lines it drops by each frame. */
export interface Path {
  speed: number
  drops: number[]
}

/**
 * The flyers a pod bursts into (spawned into slots 4 to 6, $CB72, $CB9E and $CBCA, the pod itself in slot 3 one of
 * them; the script at $CB3C): each follows its own path of rises and drops at its own speed across, from the table
 * at $CBF6, and where the path ends it goes; touching the hero it goes at once.
 */
export class Flyer extends CragsKind {
  /** The arc every path has in it ($CC0E) */
  static readonly ARC = [-4, -4, -3, -3, -3, -2, -2, -2, -2, -1, -1, -1, -1, -1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4]
  /** The paths ($CC30 on): a line's drops with the arc in it, and the speed across */
  static readonly PATHS: Path[] = [
    { speed: 3, drops: [-5, -5, -5, -5, ...Flyer.ARC, 5, 5, 5, 5, 5, 5, 5] },
    { speed: -3, drops: [-5, -5, -5, -5, ...Flyer.ARC, 5, 5, 5, 5, 5, 5, 5] },
    { speed: 2, drops: [...Flyer.ARC, 5, 5, 5] },
    { speed: -2, drops: [...Flyer.ARC, 5, 5, 5] }
  ]

  /** Its path, how far along it it is, and its speed */
  declare drops: number[]
  declare at: number
  declare speed: number

  constructor (...args: ConstructorParameters<typeof CragsKind>) {
    super(...args)
    this.drops = []
    this.at = 0
    this.speed = 0
  }

  /** Given the nth path of the table ($CC54). */
  follow (n: number): void {
    this.drops = Flyer.PATHS[n].drops
    this.speed = Flyer.PATHS[n].speed
    this.at = 0
  }

  life (): Turns { return this.flying() }

  touched (): Turns { return this.gone() }

  /** Along its path ($CB3C, $CC6E): each frame across by its speed and down by the path's next drop; at the path's
   * end, gone. */
  * flying (): Turns {
    for (;;) {
      this.c.x += this.speed
      const drop = this.drops[this.at++]
      if (drop === undefined) {
        this.vanish()
        return
      }
      this.c.y += drop
      yield
    }
  }
}
