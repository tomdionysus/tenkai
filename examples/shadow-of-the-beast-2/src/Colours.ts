import { Palette } from '../../../index.ts'

/** The Amiga's colours: 12-bit $RGB values, four bits a component. */
export class Colours {
  /** The colours each pair of hardware sprites shows its colours 1 to 3 in (0 clear): sprites 0 and 1 from 17,
   * 2 and 3 from 21, 4 and 5 from 25, 6 and 7 from 29 */
  static readonly SPRITE_PAIRS = [[0, 17, 18, 19], [0, 21, 22, 23], [0, 25, 26, 27], [0, 29, 30, 31]]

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
