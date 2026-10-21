// A frame of colour bars as the original's data holds it: its last colour's number, how far down, the colours.

import { BarFrame } from '../../remake/src/BarFrame.js'

const LAST = 0
const DOWN = 2
const COLOURS = 4

export class BarFrameReader {
  /**
   * @param {Memory} data the original's memory
   * @param {number} at the place
   */
  static read (data, at) {
    const last = data.word(at + LAST)
    return new BarFrame({ last, down: data.word(at + DOWN), colours: Array.from({ length: last + 1 }, (_, i) => data.word(at + COLOURS + i * 2)) })
  }
}
