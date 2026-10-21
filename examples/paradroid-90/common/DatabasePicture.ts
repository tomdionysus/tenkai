// The robot database's picture: the frame of boxes drawn around it (each a place across and down and its box's
// step), and where the class's two frames are drawn (across, down, depth).

import type { DatabasePictureValues } from './types.ts'

export class DatabasePicture {
  declare boxes: DatabasePictureValues['boxes']
  declare frames: DatabasePictureValues['frames']

  /** @param values { boxes: [{ x, y, step }], frames: [{ x, y, depth }] } */
  constructor ({ boxes, frames }: DatabasePictureValues) {
    this.boxes = boxes
    this.frames = frames
  }
}
