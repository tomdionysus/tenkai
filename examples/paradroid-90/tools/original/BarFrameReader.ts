// A frame of colour bars as the original's data holds it: its last colour's number, how far down, the colours.

import { BarFrame } from '../../common/BarFrame.ts'
import type { Memory } from './Memory.ts'

const LAST = 0
const DOWN = 2
const COLOURS = 4

export class BarFrameReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): BarFrame {
    const last = data.word(at + LAST)
    return new BarFrame({ last, down: data.word(at + DOWN), colours: Array.from({ length: last + 1 }, (_, i) => data.word(at + COLOURS + i * 2)) })
  }
}
