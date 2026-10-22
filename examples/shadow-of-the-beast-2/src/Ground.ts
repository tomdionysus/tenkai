import type { Foreground } from './Foreground.ts'
import type { GroundData } from './types.ts'

/** Which way a wall is met. */
export type Side = 'left' | 'right'

/**
 * What the place's foreground is to walk on: the tiles from the first ground tile on carry a height in each
 * two-pixel column, the line the ground starts at from the tile's top; some of the later tiles are walls, met from
 * one side or the other; others are ladders and ropes. A place may also have invisible walls.
 */
export class Ground {
  /** A column's height where the tile has no ground in it */
  static readonly NONE = 32
  /** The tiles met as a wall going right: this one and those after it */
  static readonly WALL_RIGHT = 0xbf
  /** The tiles met as a wall going left: these, first to last */
  static readonly WALL_LEFT = [0xb8, 0xc0]
  /** The ladders' and ropes' tiles, first to last; the first three are their tops */
  static readonly LADDER = [0x88, 0x8d]
  static readonly LADDER_TOP = 0x8a
  /** Where the original keeps the ground's heights: 16 bytes a ground tile, from the tile HEIGHTS_FIRST on */
  static readonly HEIGHTS = 0x5125c
  static readonly HEIGHTS_FIRST = 0x90

  declare foreground: Foreground
  declare data: GroundData
  /** The place's invisible walls, in the hero's place: the x he stops at going each way, while his y is in a
   * range */
  declare limits: Partial<Record<Side, { x: number, y: [number, number] }>>

  constructor ({ foreground, data, limits = {} }: { foreground: Foreground, data: GroundData, limits?: Partial<Record<Side, { x: number, y: [number, number] }>> }) {
    this.foreground = foreground
    this.data = data
    this.limits = limits
  }

  /** Whether an invisible wall stops the hero at (x, y) going to that side. */
  isLimit (x: number, y: number, side: Side): boolean {
    const limit = this.limits[side]
    return !!limit && x === limit.x && y >= limit.y[0] && y <= limit.y[1]
  }

  /** The tile at world pixel x in a map row. */
  tile (x: number, row: number): number {
    return this.foreground.tileAt(Math.floor(x / 32), row)
  }

  /** Whether a tile is ground (has heights). */
  isGround (tile: number): boolean {
    return tile >= this.data.first && tile < this.data.first + this.data.heights.length
  }

  /** The height of the ground at world pixel x in a ground tile: lines from the tile's top, NONE for none. */
  height (tile: number, x: number): number {
    return this.data.heights[tile - this.data.first][(x & 31) >> 1]
  }

  /** Change a height of the ground, by its address in the original's table of heights (the creatures' routines lay
   * and open bridges and floors so). */
  setHeight (address: number, height: number): void {
    const at = address - Ground.HEIGHTS
    const heights = this.data.heights[(at >> 4) + Ground.HEIGHTS_FIRST - this.data.first]
    if (at >= 0 && heights) heights[at & 15] = height & 0xff
  }

  /** Whether a tile is part of a ladder or a rope, or its top. */
  isLadder (tile: number): boolean {
    return tile >= Ground.LADDER[0] && tile <= Ground.LADDER[1]
  }

  isLadderTop (tile: number): boolean {
    return tile >= Ground.LADDER[0] && tile <= Ground.LADDER_TOP
  }

  /** Whether a tile stops the hero going to that side. */
  isWall (tile: number, side: Side): boolean {
    return side === 'right' ? tile >= Ground.WALL_RIGHT : tile >= Ground.WALL_LEFT[0] && tile <= Ground.WALL_LEFT[1]
  }
}
