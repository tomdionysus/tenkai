// A deck cell with furniture laid on it, composed as the original composes it, from what the server says the cell
// holds: its tile's number and its overlays, the head of the cell's chain first, each [picture's number, flags]. The
// first overlay neither hidden nor masked is opaque: it is the cell's picture (else the tile is); the overlays before
// it are laid on in turn toward the head, which ends on top: a shading darkens (where it has a 0 the pixel loses
// plane 0), a masked overlay adds its colours where it keeps what is under and puts its own elsewhere. The pictures
// come from the tile and overlay sheets (see PictureSheets): an overlay picture's four layers are four cells of the
// row its number gives.

import { IndexedSurface } from '../../../../index.js'

const TILE = 8
const PIXELS = 64
const LAYERS = { opaque: 0, masked: 1, shading: 2, keep: 3 }
// An overlay's flags: hidden, a shading, masked
const HIDDEN = 0x20
const SHADING = 0x40
const MASKED = 0x80

export class CellPainter {
  /**
   * @param {object} options
   * @param {PictureSheets} options.pictures the tiles and the overlays
   */
  constructor ({ pictures }) {
    this.pictures = pictures
  }

  // One layer of an overlay picture's, by its number
  layer (picture, name) {
    const p = this.pictures.overlays.get(picture * 4 + LAYERS[name])
    if (!p) throw new Error('no overlay picture ' + picture)
    return p.pixels
  }

  /** A cell [tile, [[picture, flags], ...]] as an 8 x 8 surface. */
  compose ([tile, overlays]) {
    const opaque = overlays.findIndex(([, flags]) => !(flags & (HIDDEN | MASKED)))
    const pixels = Int16Array.from(opaque >= 0 ? this.layer(overlays[opaque][0], 'opaque') : this.pictures.tiles.get(tile).pixels)
    for (let i = (opaque >= 0 ? opaque : overlays.length) - 1; i >= 0; i--) {
      const [picture, flags] = overlays[i]
      if (flags & HIDDEN) continue
      if (flags & SHADING) {
        const s = this.layer(picture, 'shading')
        for (let k = 0; k < PIXELS; k++) if (!s[k]) pixels[k] &= ~1
      } else {
        const keep = this.layer(picture, 'keep')
        const masked = this.layer(picture, 'masked')
        for (let k = 0; k < PIXELS; k++) pixels[k] = keep[k] ? pixels[k] | masked[k] : masked[k]
      }
    }
    return new IndexedSurface({ width: TILE, height: TILE, pixels })
  }
}
