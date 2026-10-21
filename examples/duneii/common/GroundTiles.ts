// Which ICON.ICN tile shows a tile of ground: each kind of ground has a run of 16 edge pieces in the icon map's
// landscape group, picked by which of the four neighbours are the same kind (rock joins mountain, spice joins
// thick spice). Plain sand is one tile with three variants. The map generator uses it, and so does the battle
// whenever ground changes (spice laid or harvested).

import Autotile from '../../../lib/Autotile.ts'

export class GroundTiles {
  declare iconMap: number[]
  declare autotile: Autotile<number>

  /**
   * @param options
   * @param options.iconMap ICON.MAP's words (group offsets, then tile numbers)
   */
  constructor ({ iconMap }: { iconMap: number[] }) {
    this.iconMap = iconMap
    this.autotile = new Autotile<number>({ joins: (c, n) => n === c || n === GroundTiles.JOINS[c], base: (c) => GroundTiles.PIECE_BASE[c] ?? 0 })
  }

  // What each kind joins besides itself: rock joins mountain, spice thick spice
  static get JOINS (): Record<number, number> { return { 4: 6, 8: 9 } }

  static get SAND () { return 0 }
  static get DUNES () { return 2 }
  static get ROCK () { return 4 }
  static get MOUNTAIN () { return 6 }
  static get SPICE () { return 8 }
  static get THICK_SPICE () { return 9 }
  static get BLOOM () { return 14 }
  // The icon map's group of spice bloom pictures (its first, the bloom)
  static get BLOOM_GROUP () { return 10 }

  // The icon map's group of landscape pieces, and its plain sand tile with its variants
  static get LANDSCAPE_GROUP () { return 9 }
  static get SAND_TILE () { return 0x8f }
  static get SAND_VARIANT_LAST () { return 0x91 }

  // Where each landscape's run of 16 edge pieces starts in the landscape group
  static get PIECE_BASE (): Record<number, number> {
    return { 0: 0, 2: 0x13, 4: 1, 6: 0x23, 8: 0x33, 9: 0x43 }
  }

  /** The edge piece (an index into the landscape group) of a tile among its neighbours' kinds. */
  piece (c: number, up: number, right: number, down: number, left: number): number {
    if (c === GroundTiles.SAND) return 0
    return this.autotile.pieceOf(c, [up, right, down, left])
  }

  /** The tile number of an edge piece. */
  tileOf (piece: number): number {
    return this.iconMap[this.iconMap[GroundTiles.LANDSCAPE_GROUP] + piece] & 0x1ff
  }

  /**
   * The tile for map tile i among `kinds` (4096), with the map's edges counting as the same kind. Sand keeps
   * `sandTile` when given (a variant already chosen), else the plain sand tile.
   */
  tileAt (kinds: ArrayLike<number>, i: number, sandTile?: number): number {

    const x = i & 63
    const y = i >> 6
    const c = kinds[i]
    const up = y === 0 ? c : kinds[i - 64]
    const down = y === 63 ? c : kinds[i + 64]
    const left = x === 0 ? c : kinds[i - 1]
    const right = x === 63 ? c : kinds[i + 1]
    const tile = this.tileOf(this.piece(c, up, right, down, left))
    if (tile === GroundTiles.SAND_TILE && sandTile !== undefined && sandTile >= GroundTiles.SAND_TILE && sandTile <= GroundTiles.SAND_VARIANT_LAST) return sandTile
    return tile
  }
}
