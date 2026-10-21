// The asteroid view as the original draws it: the stars, the rock body hanging under the surface (each rim cell's
// pile of rock pieces), then the surface cell by cell, rows from the top, each cell a 16-pixel strip standing on its
// place (ground, rock, a building, or a building's scaffold while it goes up), with what stands on the cell drawn
// after it. The view's places (column c, row r) stand at x = 16c (8 more on odd rows), y = 50 + 4r; which cell each
// place shows, and so the drawing order, is the view's rotation's (ViewRotation): in rotation 0 a cell's place is its
// own (row, column).

export class AsteroidPainter {
  /**
   * @param {object} options
   * @param {Pictures} options.pictures
   * @param {ViewRotation} [options.rotations] The four rotations (without them the view is drawn in rotation 0)
   */
  constructor ({ pictures, rotations = null }) {
    this.pictures = pictures
    this.rotations = rotations
    const surface = pictures.groups.surface
    this.tiles = surface.tiles
    this.scaffold = surface.scaffold.pictures
    this.piles = surface.undersides.piles
  }

  static get TOP () { return 50 }
  static get ROW () { return 4 }
  static get CELL () { return 16 }
  // A pile's pieces start 4 lines above the cell's place and each lies 7 lines below the one before
  static get PILE_TOP () { return -4 }
  static get PILE_STEP () { return 7 }

  /** Where a cell's strip stands: its bottom-left pixel. */
  static place (row, column) {
    return { x: AsteroidPainter.CELL * column + (row % 2 ? AsteroidPainter.CELL / 2 : 0), y: AsteroidPainter.TOP + AsteroidPainter.ROW * row }
  }

  /** Where a cell stands in a rotation (its strip's bottom-left pixel), or null if the rotation leaves it out. */
  placeOf (row, column, rotation = 0) {
    if (!this.rotations) return AsteroidPainter.place(row, column)
    return this.rotations.placeOfCell(rotation, row, column)
  }

  /** The cells in a rotation's drawing order: fn(row, column, place) with the place's { x, y }. */
  inOrder (rows, columns, rotation, fn) {
    if (this.rotations) {
      this.rotations.each(rotation, (place, r, c) => fn(r, c, this.rotations.at(place)))
      return
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) fn(r, c, AsteroidPainter.place(r, c))
  }

  /** The cell under a point of the screen (the strip whose ground holds it), or null. */
  static cellAt (x, y, rows, columns) {
    const row = Math.floor((y - AsteroidPainter.TOP) / AsteroidPainter.ROW)
    if (row < 0 || row >= rows) return null
    const column = Math.floor((x - (row % 2 ? AsteroidPainter.CELL / 2 : 0)) / AsteroidPainter.CELL)
    if (column < 0 || column >= columns) return null
    return { row, column }
  }

  /**
   * The still part: the stars and the rock body.
   * @param {IndexedSurface} frame
   * @param {object} surface The asteroid's surface as the server sends it ({ tiles, edges })
   * @param {number} rotation
   */
  background (frame, surface, rotation = 0) {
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
   * @param {IndexedSurface} frame
   * @param {object} surface { tiles, buildings: per cell the building's type or 0, stages: per cell the scaffold
   *   stage 0-3 while it goes up, else -1 }
   * @param {function} after Called after each cell is drawn, (row, column), for what stands on it
   * @param {number} rotation
   */
  cells (frame, surface, after = null, rotation = 0) {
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
  building (type) {
    return this.tiles[type] || (this.aliens && this.aliens[type]) || null
  }

  /** The alien race's buildings for this game (their strips come with the race). */
  race (buildings) {
    this.aliens = {}
    for (const [type, b] of Object.entries(buildings || {})) this.aliens[type] = b.picture
  }

  draw (frame, surface, rotation = 0) {
    this.background(frame, surface, rotation)
    this.cells(frame, surface, null, rotation)
  }
}
