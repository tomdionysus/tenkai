// Which picture a wall shows, as the original joins walls (OpenDUNE's Structure_ConnectWall): a bit for each of its
// four neighbours (north, east, south, west) that is a wall too or a destroyed wall's rubble, and a further bit for
// each that is rubble; a table from those bits to its picture in the wall icon group (the table's value plus one).

import Autotile from '../../../lib/Autotile.ts'
import { MapGrid } from './MapGrid.ts'

export class WallPieces {
  /** The joining's autotile, made when first wanted */
  declare static autotile?: Autotile<number>

  static get WALL () { return 1 }
  static get RUBBLE () { return 2 }

  // The joining as an autotile: a neighbour that is a wall joins the one way, rubble both ways
  static get AUTOTILE (): Autotile<number> {
    return WallPieces.autotile || (WallPieces.autotile = new Autotile<number>({
      around: WallPieces.AROUND,
      joins: (c, n) => n === WallPieces.RUBBLE ? 3 : n === WallPieces.WALL ? 1 : 0,
      table: WallPieces.TABLE,
      base: 1
    }))
  }

  static get TABLE (): number[] {
    return [
      0, 3, 1, 2, 3, 3, 4, 5, 1, 6, 1, 7, 8, 9, 10, 11,
      1, 12, 1, 19, 1, 16, 1, 31, 1, 28, 1, 52, 1, 45, 1, 59,
      3, 3, 13, 20, 3, 3, 22, 32, 3, 3, 13, 53, 3, 3, 38, 60,
      5, 6, 7, 21, 5, 6, 7, 33, 5, 6, 7, 54, 5, 6, 7, 61,
      9, 9, 9, 9, 17, 17, 23, 34, 9, 9, 9, 9, 25, 46, 39, 62,
      11, 12, 11, 12, 13, 18, 13, 35, 11, 12, 11, 12, 13, 47, 13, 63,
      15, 15, 16, 16, 17, 17, 24, 36, 15, 15, 16, 16, 17, 17, 40, 64,
      19, 20, 21, 22, 23, 24, 25, 37, 19, 20, 21, 22, 23, 24, 25, 65,
      27, 27, 27, 27, 27, 27, 27, 27, 14, 29, 14, 55, 26, 48, 41, 66,
      29, 30, 29, 30, 29, 30, 29, 30, 31, 30, 31, 56, 31, 49, 31, 67,
      33, 33, 34, 34, 33, 33, 34, 34, 35, 35, 15, 57, 35, 35, 42, 68,
      37, 38, 39, 40, 37, 38, 39, 40, 41, 42, 43, 58, 41, 42, 43, 69,
      45, 45, 45, 45, 46, 46, 46, 46, 47, 47, 47, 47, 27, 50, 43, 70,
      49, 50, 49, 50, 51, 52, 51, 52, 53, 54, 53, 54, 55, 51, 55, 71,
      57, 57, 58, 58, 59, 59, 60, 60, 61, 61, 62, 62, 63, 63, 44, 72,
      65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 73
    ]
  }

  // The neighbours in the bits' order: north, east, south, west (OpenDUNE's g_table_mapDiff)
  static get AROUND (): number[][] { return [[0, -1], [1, 0], [0, 1], [-1, 0]] }

  /**
   * The picture (an index into the wall icon group) of a wall on a tile, `isWall(tile)` saying where walls stand and
   * `isRubble(tile)` where destroyed walls lie.
   */
  static piece (tile: number, isWall: (tile: number) => boolean, isRubble: (tile: number) => boolean): number {
    const at = (x: number, y: number): number => {

      if (!MapGrid.inside(x, y)) return 0
      const t = MapGrid.pack(x, y)
      return isRubble(t) ? WallPieces.RUBBLE : isWall(t) ? WallPieces.WALL : 0
    }
    return WallPieces.AUTOTILE.piece(MapGrid.x(tile), MapGrid.y(tile), at)
  }
}
