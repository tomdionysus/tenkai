// The officers' frames: one picture (data/officer.png, in Tweddell's colours) as palette numbers, shown through a
// palette for each officer (the original swaps two colours: Tweddell 3 and 11, Hambleton 9 and 10, Knight 4 and 8),
// and through that palette frozen grey for his thaw (src/FrozenTint.js). Tenkai's IndexedSurface and Palette do the
// work: the frames are indexed once, the officers are palette variants.

import { IndexedSurface, Palette } from '../../../../index.js'

export class OfficerSheets {
  /**
   * @param {object} parts
   * @param {HTMLImageElement} parts.image The frames (Tweddell's colours)
   * @param {object} parts.data officers.json: `palette` (CSS colours) and `colours` (each officer's two entries)
   * @param {FrozenTint} parts.frozen The thaw's tint
   */
  constructor ({ image, data, frozen }) {
    this.palette = Palette.fromCSS(data.palette)
    this.surface = IndexedSurface.fromImage(image, this.palette)
    this.colours = data.colours
    this.frozen = frozen
  }

  /** Officer k's palette: entries 3 and 11 (Tweddell's two colours) his own two. */
  paletteOf (k) {
    const p = this.palette.clone()
    const [a, b] = this.colours[k]
    p.set(3, ...this.palette.get(a))
    p.set(11, ...this.palette.get(b))
    return p
  }

  /** Officer k's frames in his colours, as a canvas. */
  sheet (k) {
    return this.surface.toCanvas(this.paletteOf(k))
  }

  /** Officer k's frames frozen grey, as a canvas. */
  frozenSheet (k) {
    return this.surface.toCanvas(this.frozen.palette(this.paletteOf(k)))
  }
}
