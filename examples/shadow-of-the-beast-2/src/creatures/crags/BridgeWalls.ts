import type { Turns } from '../Kind.ts'
import { signed } from '../Kind.ts'
import { CragsKind } from './CragsKind.ts'

/**
 * The walls of the bridge's pair (group 5's last, slot 4, $BA32; unseen): each frame it keeps the camera between the
 * two pillars once they have fallen, with the camera's walls: east of the pair the left wall where the first pillar
 * fell, west of them the right wall where the second did, between them both; at the bridge's ends no walls, and at
 * its west end the pair and their planks are gone for good, this with them.
 */
export class BridgeWalls extends CragsKind {
  /** The walls hold for the camera's y in this range */
  static readonly WALL_Y: [number, number] = [16416, 28880]
  /** A pillar has fallen when it is this low */
  static readonly FALLEN = 16592
  /** The camera's x at the bridge's west end (all gone) and its east end (no walls) */
  static readonly WEST_END = 13456
  static readonly EAST_END = 13906
  /** East of the pair from EAST, the left wall there; west of them up to WEST, the right wall there; between them
   * from MID_FROM to MID_TO, the left wall at MID_FROM and the right at MID_TO */
  static readonly EAST = 13704
  static readonly WEST = 13592
  static readonly MID_FROM = 13640
  static readonly MID_TO = 13656
  /** The pillars' slots and the slots of all four of the pair's */
  static readonly FIRST_PILLAR = 0
  static readonly SECOND_PILLAR = 2
  static readonly PAIR_SLOTS = [0, 1, 2, 3]

  life (): Turns { return this.keeping() }

  * keeping (): Turns {
    for (;;) {
      this.hold()
      yield
    }
  }

  /** Whether a pillar has fallen. */
  fallen (slot: number): boolean {
    return signed(this.slot(slot).y) >= BridgeWalls.FALLEN
  }

  /** A wall held at an x, or not at all, for the walls' range. */
  wall (side: 'left' | 'right', x: number | null): void {
    if (x === null) this.world.clearWall(side)
    else this.world.setWall(side, x, ...BridgeWalls.WALL_Y)
  }

  /** The walls each frame ($BA3C). */
  hold (): void {
    const cx = signed(this.camera.x)
    const first = this.fallen(BridgeWalls.FIRST_PILLAR)
    const second = this.fallen(BridgeWalls.SECOND_PILLAR)
    for (const side of ['left', 'right'] as const) this.wall(side, this.world.walls[side]?.x ?? null)
    if (cx === BridgeWalls.WEST_END) {
      for (const n of BridgeWalls.PAIR_SLOTS) this.sendTo(n, (k) => k.dead())
    }
    if (cx === BridgeWalls.WEST_END || cx === BridgeWalls.EAST_END) {
      this.world.clearWall('left')
      this.world.clearWall('right')
      if (cx === BridgeWalls.WEST_END) this.become(this.dead())
      return
    }
    if (cx >= BridgeWalls.EAST) {
      this.wall('left', first ? BridgeWalls.EAST : null)
      return
    }
    if (cx <= BridgeWalls.WEST) {
      this.wall('right', second ? BridgeWalls.WEST : null)
      return
    }
    if (cx > BridgeWalls.MID_TO || cx < BridgeWalls.MID_FROM) return
    this.wall('left', second ? BridgeWalls.MID_FROM : null)
    this.wall('right', first ? BridgeWalls.MID_TO : null)
  }
}
