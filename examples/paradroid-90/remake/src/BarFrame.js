// A frame of colour bars: how far down from the mob it starts, and its colours (one a line, going round after the
// last).

export class BarFrame {
  /** @param {object} values { last, down, colours } */
  constructor ({ last, down, colours }) {
    this.last = last
    this.down = down
    this.colours = colours
  }
}
