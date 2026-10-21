// An asteroid's surface: a staggered isometric grid, 17 cells across and 33 rows down, odd rows half a cell to the
// right of even ones. Each cell is space, bare ground (where building is allowed), or rock and craters; a rim piece
// at the edge; whether it lies far enough from the edge for a landing pad; and the building standing on it, if any.
// A surface is fixed by the asteroid's slot in the belt; only the bare ground's look is drawn again at random when a
// game starts.

import type { Random } from '../../common/Random.ts'
import type { Cell, TileKinds } from '../../common/types.ts'

/** The options of a {@link Surface}. */
export interface SurfaceOptions {
  tiles: number[][]
  edges: number[][]
  interior: string[]
  kinds: TileKinds
}

/** Why a building may not stand at a cell, or 'ok'. */
export type Site = 'ok' | 'space' | 'obstructed' | 'occupied'

/** A surface as saved: its cells, the interior as rows of '1' and '0'. */
export interface SurfaceSave {
  tiles: number[][]
  edges: number[][]
  interior: string[]
  buildings: number[][]
  damage: number[][]
}

export class Surface {
  declare tiles: number[][]
  declare edges: number[][]
  declare interior: boolean[][]
  declare kinds: TileKinds
  declare rows: number
  declare columns: number
  /** The building standing on each cell, by its id, or 0. */
  declare buildings: number[][]
  /** Each cell's damage picture, 0-3, drawn over the building there. */
  declare damage: number[][]

  /**
   * @param options
   * @param options.tiles Each row's tiles
   * @param options.edges Each row's rim pieces (0 inside)
   * @param options.interior Each row's cells far from the edge ('1')
   * @param options.kinds The tile numbers: { space, bareGround: [], obstructed: [] }
   */
  constructor ({ tiles, edges, interior, kinds }: SurfaceOptions) {
    this.tiles = tiles.map((r) => r.slice())
    this.edges = edges.map((r) => r.slice())
    this.interior = interior.map((r) => r.split('').map((c) => c === '1'))
    this.kinds = kinds
    this.rows = this.tiles.length
    this.columns = this.tiles[0].length
    this.buildings = this.tiles.map((r) => r.map(() => 0))
    this.damage = this.tiles.map((r) => r.map(() => 0))
  }

  inside (row: number, column: number): boolean {
    return row >= 0 && row < this.rows && column >= 0 && column < this.columns
  }

  isSpace (row: number, column: number): boolean {
    return !this.inside(row, column) || this.tiles[row][column] === this.kinds.space
  }

  isBare (row: number, column: number): boolean {
    return this.inside(row, column) && this.kinds.bareGround.includes(this.tiles[row][column])
  }

  isInterior (row: number, column: number): boolean {
    return this.inside(row, column) && this.interior[row][column]
  }

  /**
   * The cells a building takes from a cell: one, or four for the large buildings (the cell, the two below it on the
   * next row, and the one two rows down).
   */
  footprint (row: number, column: number, cells: number): Cell[] {
    if (cells !== 4) return [[row, column]]
    const left = row % 2 ? column : column - 1
    return [[row, column], [row + 1, left], [row + 1, left + 1], [row + 2, column]]
  }

  /**
   * Whether a building of `cells` cells may stand at a cell: 'ok', or why not ('space', 'obstructed', 'occupied').
   * Space comes first, then a building there, then the ground, for each cell in turn.
   */
  site (row: number, column: number, cells: number): Site {
    for (const [r, c] of this.footprint(row, column, cells)) {
      if (this.isSpace(r, c)) return 'space'
      if (this.buildings[r][c]) return 'occupied'
      if (!this.isBare(r, c)) return 'obstructed'
    }
    return 'ok'
  }

  /**
   * A free place for a building, as the original finds one for the buildings it puts up itself (the first C.P.U.,
   * the aliens'): from a row drawn at random among 9-29, each row in turn (rows 0-29, round to the start), columns
   * 0-14 from the left. Answers the cells, or null.
   */
  findPlace (random: Random, cells: number): Cell[] | null {
    const start = random.next(21) + 9
    let row = start
    for (;;) {
      for (let column = 0; column < 15; column++) {
        if (this.site(row, column, cells) === 'ok') return this.footprint(row, column, cells)
      }
      row++
      if (row === start) return null
      if (row === 30) {
        row = 0
        if (start === 0) return null
      }
    }
  }

  /** A building put on its cells. */
  place (id: number, cells: Cell[]): void {
    for (const [r, c] of cells) {
      this.buildings[r][c] = id
      this.damage[r][c] = 0
    }
  }

  /** A building gone: its cells bare ground again (the look given). */
  clear (id: number, ground: number): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.columns; c++) {
        if (this.buildings[r][c] !== id) continue
        this.buildings[r][c] = 0
        this.damage[r][c] = 0
        this.tiles[r][c] = ground
      }
    }
  }

  /**
   * Every cell with a building still on it or left from an old building (a tile past the rocks) bare ground again,
   * of a look drawn at random, row by row.
   */
  scatter (random: Random): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.columns; c++) {
        const t = this.tiles[r][c]
        if (!this.buildings[r][c] && t <= this.kinds.obstructed[this.kinds.obstructed.length - 1]) continue
        this.buildings[r][c] = 0
        this.damage[r][c] = 0
        this.tiles[r][c] = this.kinds.bareGround[random.next(this.kinds.bareGround.length)]
      }
    }
  }

  save (): SurfaceSave {
    return { tiles: this.tiles, edges: this.edges, interior: this.interior.map((r) => r.map((b) => (b ? '1' : '0')).join('')), buildings: this.buildings, damage: this.damage }
  }

  static load (saved: SurfaceSave, kinds: TileKinds): Surface {
    const s = new Surface({ tiles: saved.tiles, edges: saved.edges, interior: saved.interior, kinds })
    s.buildings = saved.buildings.map((r) => r.slice())
    s.damage = saved.damage.map((r) => r.slice())
    return s
  }
}
