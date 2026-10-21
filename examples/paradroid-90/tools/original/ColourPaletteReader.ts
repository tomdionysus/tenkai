// A palette as the original's data holds it: an object whose pointer at +6 names its sixteen $RGB words.

import { ColourPalette } from '../../common/ColourPalette.ts'
import type { Memory } from './Memory.ts'

const DATA = 6
const COLOURS = 16

export class ColourPaletteReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): ColourPalette {
    const colours = data.long(at + DATA)
    return new ColourPalette(Array.from({ length: COLOURS }, (_, i) => data.word(colours + i * 2)))
  }
}
