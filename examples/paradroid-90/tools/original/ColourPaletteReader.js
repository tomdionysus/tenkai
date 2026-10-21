// A palette as the original's data holds it: an object whose pointer at +6 names its sixteen $RGB words.

import { ColourPalette } from '../../remake/src/ColourPalette.js'

const DATA = 6
const COLOURS = 16

export class ColourPaletteReader {
  /**
   * @param {Memory} data the original's memory
   * @param {number} at the place
   */
  static read (data, at) {
    const colours = data.long(at + DATA)
    return new ColourPalette(Array.from({ length: COLOURS }, (_, i) => data.word(colours + i * 2)))
  }
}
