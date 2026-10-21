// A clip box: the lines and columns a mob is drawn within (its `clip` names one). The sprites are clipped at the top
// line, the colour bars a line above it, both at the bottom; across, at the left and right columns.

export class ClipBox {
  /** @param {object} values { top, barTop, bottom, left, right } */
  constructor ({ top, barTop, bottom, left, right }) {
    this.top = top
    this.barTop = barTop
    this.bottom = bottom
    this.left = left
    this.right = right
  }
}
