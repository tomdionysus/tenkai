// One of the original's palettes: its sixteen colours ($RGB). The clients are sent them at the fade's level.

export class ColourPalette {
  declare colours: number[]

  /** @param colours sixteen $RGB colours */
  constructor (colours: number[]) {
    this.colours = colours
  }
}
