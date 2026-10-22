import { Palette } from '../../../index.ts'

/** The Amiga's colours: 12-bit $RGB values, four bits a component. */
export class Colours {
  /** A palette of 32 entries (the Amiga's lores display) from 12-bit colours, entry n from colours[n]. */
  static palette (colours: number[]): Palette {
    const rgb = new Uint8Array(32 * 3)
    colours.forEach((c, i) => {
      rgb[i * 3] = ((c >> 8) & 15) * 17
      rgb[i * 3 + 1] = ((c >> 4) & 15) * 17
      rgb[i * 3 + 2] = (c & 15) * 17
    })
    return new Palette({ size: 32, colors: rgb })
  }
}
