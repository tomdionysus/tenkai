// The border round a screen drawn over the live game (a console, a terminal, the map, the menu, the scanner, the
// factory desk, the promotion letter): the screens that filled the original's frame now sit over the station
// view, each in a bevelled frame of simple lines in the HUD's own colours (data/hud.png): a black outline, a
// raised edge (light above and left, dark below and right), a grey band, a sunken edge, and the HUD's dark blue
// against the screen.

import type { Rect } from '../../../index.ts'

// From the outside in: [top and left, bottom and right]
const RINGS: [string, string][] = [
  ['#000000', '#000000'],
  ['#cccccc', '#666666'],
  ['#aaaaaa', '#aaaaaa'],
  ['#666666', '#cccccc'],
  ['#002244', '#002244']
]

export class ScreenFrame {
  /** How far the frame reaches outside the screen's rectangle. */
  get width (): number { return RINGS.length }

  /** The frame round `rect` ({ x, y, width, height }, in the screen's coordinates), outside it. */
  draw (context: CanvasRenderingContext2D, rect: Rect): void {
    RINGS.forEach(([lit, shade], i) => {
      const d = RINGS.length - i
      const x = rect.x - d
      const y = rect.y - d
      const w = rect.width + 2 * d
      const h = rect.height + 2 * d
      context.fillStyle = lit
      context.fillRect(x, y, w, 1)
      context.fillRect(x, y, 1, h)
      context.fillStyle = shade
      context.fillRect(x, y + h - 1, w, 1)
      context.fillRect(x + w - 1, y, 1, h)
    })
  }
}
