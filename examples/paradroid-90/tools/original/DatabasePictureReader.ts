// The robot database's picture as the original's data holds it: the boxes to a negative place, then the frames.

import { DatabasePicture } from '../../common/DatabasePicture.ts'
import type { Memory } from './Memory.ts'
import type { DatabasePictureValues } from '../../common/types.ts'

const BOX = 6
const FRAME = 6
const FRAMES = 2

export class DatabasePictureReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): DatabasePicture {
    const boxes: DatabasePictureValues['boxes'] = []
    for (; data.sword(at) >= 0; at += BOX) boxes.push({ x: data.word(at), y: data.word(at + 2), step: data.word(at + 4) })
    at += 2
    const frames: DatabasePictureValues['frames'] = []
    for (let k = 0; k < FRAMES; k++, at += FRAME) frames.push({ x: data.sword(at), y: data.sword(at + 2), depth: data.sword(at + 4) })
    return new DatabasePicture({ boxes, frames })
  }
}
