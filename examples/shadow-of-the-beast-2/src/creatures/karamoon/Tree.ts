import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/**
 * The tree at the mount's ground's end (groups 5 and 6, slot 4, $BCC2): while it stands it holds the camera's right
 * wall, and each frame looks for the camera at the ground's end, where it goes. Struck down it goes up in smoke, two
 * more puffs after it, and the wall goes.
 */
export class Tree extends KaramoonKind {
  /** The wall going right: its x, for the camera's y up to WALL_TO */
  static readonly WALL_X = 18976
  static readonly WALL_TO = 16104
  /** Its death: the puffs' slots, and where its smoke is from its own place */
  static readonly PUFFS: Array<[number, string]> = [[5, 'tree-smoke-0'], [6, 'tree-smoke-1']]
  static readonly SMOKE_AT: [number, number] = [8, 45]

  die (): Turns { return this.dying() }

  /** Standing ($BCC2, $BD88, $BD9A). */
  * life (): Turns {
    this.world.setWall('right', Tree.WALL_X, 0, Tree.WALL_TO)
    for (;;) {
      if (this.atEnd) this.become(this.gone())
      yield
    }
  }

  /** Struck down ($BCD0, $BDB0): the puffs spawned, the wall gone, up in smoke (raw, the steps on counter A with waits
   * on B), gone for good. */
  * dying (): Turns {
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    for (const [slot, puff] of Tree.PUFFS) this.spawn(slot, puff)
    this.world.clearWall('right')
    this.c.x += Tree.SMOKE_AT[0]
    this.c.y += Tree.SMOKE_AT[1]
    this.c.mode = -1
    this.smokeStart()
    yield * this.smoking('countA', 'countB')
    this.kill()
  }
}
