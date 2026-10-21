// One of the original's palettes: its sixteen colours ($RGB). The clients are sent them at the fade's level.

export class ColourPalette {
  /** @param {number[]} colours sixteen $RGB colours */
  constructor (colours) {
    this.colours = colours
  }
}
