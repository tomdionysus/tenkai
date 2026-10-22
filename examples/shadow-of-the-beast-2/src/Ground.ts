import type { Foreground } from './Foreground.ts'
import type { GroundData } from './types.ts'

/** Which way a wall is met. */
export type Side = 'left' | 'right'

/**
 * What the place's foreground is to walk on: the tiles from the first ground tile on carry a height in each
 * two-pixel column, the line the ground starts at from the tile's top; some of the later tiles are walls, met from
 * one side or the other; others are ladders and ropes.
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

  declare foreground: Foreground
  declare data: GroundData

  constructor ({ foreground, data }: { foreground: Foreground, data: GroundData }) {
    this.foreground = foreground
    this.data = data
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
