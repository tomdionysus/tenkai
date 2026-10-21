// What the page marks on the map over its things, as the original draws it: the selected structure's white outline,
// the selected units' corners (three pixels each way round a 16 x 16 square), and while a structure is being placed
// its footprint, yellow where it may go, white and crossed where not. Tenkai Marks on the canvas in the map's colours
// (its palette's entries), in the map's pixels: the foreground of the map's scene of things.

import { Marks } from '../../../../index.js'

export class MapMarks {
  /**
   * @param {object} options
   * @param {Palette} options.palette The map's palette
   */
  constructor ({ palette }) {
    this.marks = new Marks({ palette })
  }

  static get WHITE () { return 28 }
  static get YELLOW () { return 14 }
  static get TILE () { return 16 }
  static get CORNER () { return 3 }

  /** A one-pixel rectangle's edges. */
  outline (context, x, y, w, h, n) {
    this.marks.outline(context, x, y, w, h, n)
  }

  /** The selection's four corners round a tile-sized square. */
  corners (context, x, y) {
    this.marks.corners(context, x, y, MapMarks.TILE, MapMarks.TILE, MapMarks.CORNER, MapMarks.WHITE)
  }

  /** The placing footprint of w x h tiles at a pixel: yellow if allowed, else white with both diagonals. */
  footprint (context, x, y, w, h, allowed) {
    const T = MapMarks.TILE
    if (allowed) this.marks.outline(context, x, y, w * T, h * T, MapMarks.YELLOW)
    else this.marks.crossed(context, x, y, w * T, h * T, MapMarks.WHITE)
  }
}
