// The asteroid view as the original draws it: the stars, the rock body hanging under the surface (each rim cell's
// pile of rock pieces), then the surface cell by cell, rows from the top, each cell a 16-pixel strip standing on its
// place (ground, rock, a building, or a building's scaffold while it goes up), with what stands on the cell drawn
// after it. The view's places (column c, row r) stand at x = 16c (8 more on odd rows), y = 50 + 4r; which cell each
// place shows, and so the drawing order, is the view's rotation's (ViewRotation): in rotation 0 a cell's place is its
// own (row, column).

import type { IndexedSurface } from '../../../index.ts'
import type { PicturesData } from '../common/types.ts'
import type { Pictures } from './Pictures.ts'
import type { ViewPlace, ViewRotation } from './ViewRotation.ts'

/** The options of an {@link AsteroidPainter}. */
export interface AsteroidPainterOptions {
  pictures: Pictures
  rotations?: ViewRotation | null
}

/** A surface as the painter draws it: its tiles and rim pieces, and per cell the building's type and scaffold stage. */
export interface PaintedSurface {
  tiles: number[][]
  edges: number[][]
  buildings: number[][]
  stages?: number[][] | null
}

export class AsteroidPainter {
  declare pictures: Pictures
  declare rotations: ViewRotation | null
  declare tiles: Record<string, string>
  declare scaffold: string[]
  declare piles: Record<string, string[]>
  /** The alien race's building strips by type. */
  declare aliens?: Record<string, string>

  /**
   * @param options
   * @param options.pictures
   * @param options.rotations The four rotations (without them the view is drawn in rotation 0)
   */
  constructor ({ pictures, rotations = null }: AsteroidPainterOptions) {
    this.pictures = pictures
    this.rotations = rotations
    const surface = pictures.groups.surface
    this.tiles = surface.tiles
    this.scaffold = surface.scaffold.pictures
    this.piles = surface.undersides.piles
  }

  static get TOP (): number { return 50 }
  static get ROW (): number { return 4 }
  static get CELL (): number { return 16 }
  // A pile's pieces start 4 lines above the cell's place and each lies 7 lines below the one before
  static get PILE_TOP (): number { return -4 }
  static get PILE_STEP (): number { return 7 }

  /** Where a cell's strip stands: its bottom-left pixel. */
  static place (row: number, column: number): ViewPlace {
    return { x: AsteroidPainter.CELL * column + (row % 2 ? AsteroidPainter.CELL / 2 : 0), y: AsteroidPainter.TOP + AsteroidPainter.ROW * row }
  }

  /** Where a cell stands in a rotation (its strip's bottom-left pixel), or null if the rotation leaves it out. */
  placeOf (row: number, column: number, rotation = 0): ViewPlace | null {
    if (!this.rotations) return AsteroidPainter.place(row, column)
    return this.rotations.placeOfCell(rotation, row, column)
  }

  /** The cells in a rotation's drawing order: fn(row, column, place) with the place's { x, y }. */
  inOrder (rows: number, columns: number, rotation: number, fn: (row: number, column: number, place: ViewPlace) => void): void {
    const rotations = this.rotations
    if (rotations) {
      rotations.each(rotation, (place, r, c) => fn(r, c, rotations.at(place)))
      return
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) fn(r, c, AsteroidPainter.place(r, c))
  }

  /**
   * The still part: the stars and the rock body.
   * @param frame
   * @param surface The asteroid's surface as the server sends it ({ tiles, edges })
   * @param rotation
   */
  background (frame: IndexedSurface, surface: Pick<PaintedSurface, 'edges'>, rotation = 0): void {
    this.pictures.draw(frame, 'stars.rotation' + rotation, 0, 0)
    this.inOrder(surface.edges.length, surface.edges[0].length, rotation, (r, c, p) => {
      const pile = surface.edges[r][c]
      if (!pile) return
      let y = p.y + AsteroidPainter.PILE_TOP
      for (const piece of this.piles[pile]) {
        this.pictures.draw(frame, piece, p.x, y)
        y += AsteroidPainter.PILE_STEP
      }
    })
  }

  /**
   * The surface's cells in order, each with what stands on it.
   * @param frame
   * @param surface { tiles, buildings: per cell the building's type or 0, stages: per cell the scaffold
   *   stage 0-3 while it goes up, else -1 }
   * @param after Called after each cell is drawn, (row, column), for what stands on it
   * @param rotation
   */
  cells (frame: IndexedSurface, surface: Omit<PaintedSurface, 'edges'>, after: ((row: number, column: number) => void) | null = null, rotation = 0): void {
    this.inOrder(surface.tiles.length, surface.tiles[0].length, rotation, (r, c, p) => {
      const tile = surface.tiles[r][c]
      if (!tile) {
        if (after) after(r, c)
        return
      }
      const type = surface.buildings[r][c]
      const stage = surface.stages ? surface.stages[r][c] : -1
      const picture = type ? (stage >= 0 ? this.scaffold[stage] : this.building(type)) : this.tiles[tile]
      if (picture) this.pictures.place(frame, picture, p.x, p.y + 2)
      if (after) after(r, c)
    })
  }

  /** A building type's strip: the player's from the surface table, an alien race's from its own. */
  building (type: number): string | null {
    return this.tiles[type] || (this.aliens && this.aliens[type]) || null
  }

  /** The alien race's buildings for this game (their strips come with the race). */
  race (buildings: PicturesData['groups']['aliens'][string]['buildings'] | null | undefined): void {
    this.aliens = {}
    for (const [type, b] of Object.entries(buildings || {})) this.aliens[type] = b.picture
  }
}
