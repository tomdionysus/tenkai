// A clip box: the lines and columns a mob is drawn within (its `clip` names one). The sprites are clipped at the top
// line, the colour bars a line above it, both at the bottom; across, at the left and right columns.

import type { ClipBoxValues } from './types.ts'

export class ClipBox {
  declare top: number
  declare barTop: number
  declare bottom: number
  declare left: number
  declare right: number

  /** @param values { top, barTop, bottom, left, right } */
  constructor ({ top, barTop, bottom, left, right }: ClipBoxValues) {
    this.top = top
    this.barTop = barTop
    this.bottom = bottom
    this.left = left
    this.right = right
  }
}
