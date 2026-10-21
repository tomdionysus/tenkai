// The officers' frames as they come out of the cryo pod: frozen grey, with a little ice blue. A palette's
// variant: every entry greyed (by its luminance) and cooled, so a sprite sheet shown through it is the same frames
// frozen (src/OfficerSheets.ts), drawn over the officer while he thaws (src/CharacterView.ts). Tenkai's Palette.map
// makes the variant.

import type { Palette, RGB } from '../../../index.ts'

export class FrozenTint {
  /** One colour, [r, g, b], frozen grey. */
  colour ([r, g, b]: RGB): RGB {
    const l = 0.3 * r + 0.59 * g + 0.11 * b
    return [Math.round(l * 0.86), Math.round(l * 0.93), Math.min(255, Math.round(l * 1.04 + 14))]
  }

  /** A copy of the palette with every entry frozen grey. */
  palette (palette: Palette): Palette {
    return palette.map((c) => this.colour(c))
  }
}
