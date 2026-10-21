// A clip box as the original's data holds it: top, the bars' top, bottom, left, and right (at +12).

import { ClipBox } from '../../remake/src/ClipBox.js'

const TOP = 0
const BAR_TOP = 2
const BOTTOM = 4
const LEFT = 6
const RIGHT = 12

export class ClipBoxReader {
  /**
   * @param {Memory} data the original's memory
   * @param {number} at the place
   */
  static read (data, at) {
    return new ClipBox({ top: data.sword(at + TOP), barTop: data.sword(at + BAR_TOP), bottom: data.sword(at + BOTTOM), left: data.sword(at + LEFT), right: data.sword(at + RIGHT) })
  }
}
