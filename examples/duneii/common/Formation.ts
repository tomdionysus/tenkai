// Where each unit of a group goes when the group is sent to a tile (the remake's: the original moves one unit at a
// time): the group keeps its shape, centred on the tile clicked: the middle of the box round the units' tiles (to
// the nearest tile) goes there, and each unit to its place as far from it as it stands from that middle now. A
// formation that would reach off the playable area slides in just far enough to fit, as near the click as it can.

import { MapGrid } from './MapGrid.ts'
import type { Box } from './types.ts'
import type { Unit } from './Unit.ts'

export class Formation {
  /**
   * The tile for each unit, by unit.
   * @param units Units (x and y in 256ths of a tile)
   * @param tile The tile the group is sent to
   * @param limits The playable area, `{ x, y, width, height }` (the whole map when none)
   * @returns unit to tile
   */
  tiles (units: Unit[], tile: number, limits: Box | null = null): Map<Unit, number> {
    const out = new Map<Unit, number>()
    if (!units.length) return out
    const area = limits || { x: 0, y: 0, width: MapGrid.SIZE, height: MapGrid.SIZE }
    const xs = units.map((u) => u.x >> 8)
    const ys = units.map((u) => u.y >> 8)
    const left = Math.min(...xs)
    const right = Math.max(...xs)
    const top = Math.min(...ys)
    const bottom = Math.max(...ys)
    // Where the middle goes: the tile clicked, moved in as little as keeps the whole box inside the area
    const cx = Formation.middle(left, right)
    const cy = Formation.middle(top, bottom)
    const x = Formation.fit(MapGrid.x(tile), cx - left, right - cx, area.x, area.x + area.width - 1)
    const y = Formation.fit(MapGrid.y(tile), cy - top, bottom - cy, area.y, area.y + area.height - 1)
    units.forEach((u, i) => out.set(u, MapGrid.pack(x + xs[i] - cx, y + ys[i] - cy)))
    return out
  }

  /** The middle of a run of tiles, to the nearest tile. */
  static middle (from: number, to: number): number {
    return Math.round((from + to) / 2)
  }

  /**
   * A centre moved as little as keeps `before` tiles on one side and `after` on the other within [low, high] (a
   * formation wider than the area stays at its low edge).
   */
  static fit (centre: number, before: number, after: number, low: number, high: number): number {

    return Math.max(low + before, Math.min(high - after, centre))
  }
}
