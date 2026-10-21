// The game's pictures by name (pictures.json) on Tenkai's IndexedPictures: each a rectangle of a sheet of colour
// numbers, with the point the game places it by (its anchor: for a surface strip, its bottom-left pixel), and the
// groups the painters look them up by (the surface's tiles and buildings, the ships, the effects...). Drawn as they
// are, or with a colour table (a window's pictures take the colours 16 up).

import { IndexedPictures } from '../../../../index.js'

export class Pictures extends IndexedPictures {
  /**
   * @param {object} options
   * @param {object} options.table pictures.json
   * @param {object} options.sheets Each sheet's surface by name (IndexedSurface, transparent)
   */
  constructor ({ table, sheets }) {
    super({ pictures: table.pictures, sheets })
    this.table = table
    this.groups = table.groups
  }
}
