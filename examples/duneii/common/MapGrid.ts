// The 64 x 64 map's coordinates. A tile is one number (packed: y * 64 + x), as the original stores it, and a
// position within the map is in 256ths of a tile (a unit's x and y), so a tile's centre is at tile * 256 + 128.

import type { Box, Position } from './types.ts'

export class MapGrid {
  static get SIZE () { return 64 }
  static get CELLS () { return 4096 }

  static pack (x: number, y: number): number {
    return (y << 6) | x
  }

  static x (packed: number): number {
    return packed & 63
  }

  static y (packed: number): number {
    return packed >> 6
  }

  static inside (x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < 64 && y < 64
  }

  /**
   * Whether a packed tile is in a scenario's playable area (OpenDUNE's Map_IsValidPosition): `limits` is
   * `{ x, y, width, height }` for its MapScale; none, the whole map.
   */
  static playable (packed: number, limits?: Box | null): boolean {
    if (packed < 0 || packed >= MapGrid.CELLS) return false
    if (!limits) return true
    const x = packed & 63
    const y = packed >> 6
    return x >= limits.x && y >= limits.y && x < limits.x + limits.width && y < limits.y + limits.height
  }

  /** The tile a position (in 256ths of a tile) is on. */
  static tileOf (px: number, py: number): number {
    return MapGrid.pack(px >> 8, py >> 8)
  }

  /** A tile's centre, in 256ths of a tile. */
  static centre (packed: number): Position {
    return { x: (MapGrid.x(packed) << 8) | 128, y: (MapGrid.y(packed) << 8) | 128 }
  }

  /** The distance in tiles between two tiles, as the larger of the two axes plus half the smaller. */
  static distance (a: number, b: number): number {
    const dx = Math.abs(MapGrid.x(a) - MapGrid.x(b))
    const dy = Math.abs(MapGrid.y(a) - MapGrid.y(b))
    return dx > dy ? dx + (dy >> 1) : dy + (dx >> 1)
  }

  /**
   * The distance in tiles as sight measures it: the larger axis plus half the smaller, the half rounded up (from
   * the tiles' centres in 1/256 tile, plus a half, rounded down), so a tile one off a diagonal counts further.
   */
  static sightDistance (a: number, b: number): number {
    const dx = Math.abs(MapGrid.x(a) - MapGrid.x(b))
    const dy = Math.abs(MapGrid.y(a) - MapGrid.y(b))
    return dx > dy ? dx + ((dy + 1) >> 1) : dy + ((dx + 1) >> 1)
  }

  /** The tiles around one, clockwise from north, those inside the map only. */
  static neighbours (packed: number): number[] {
    const x = MapGrid.x(packed)
    const y = MapGrid.y(packed)
    const out: number[] = []
    for (const [dx, dy] of MapGrid.DIRECTIONS) {
      if (MapGrid.inside(x + dx, y + dy)) out.push(MapGrid.pack(x + dx, y + dy))
    }
    return out
  }

  /** The eight directions, clockwise from north, as [dx, dy]. */
  static get DIRECTIONS (): [number, number][] {

    return [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
  }
}
