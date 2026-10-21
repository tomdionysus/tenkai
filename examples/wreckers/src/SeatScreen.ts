// One of the client's screens over the play view (a console, the factory desk, the menu, the scanner, the map and
// information screens, a data terminal, the promotion letter) as one of the page's screens (a Tenkai Screen):
// shown while the seat's state says so (the server keeps which screen each player has open: Screen's `shown`),
// drawing itself over the HUD (or under it) in a frame, and taking every click but those on the HUD's panel (the
// droid slots and the panel's buttons are live on every screen: Screen's `through`) unless it takes every click.

import { Screen } from '../../../index.ts'

import type { Hotspots, Input, Rect } from '../../../index.ts'
import type { ScreenFrame } from './ScreenFrame.ts'

/** The parts of a {@link SeatScreen}. */
export interface SeatScreenParts {
  shown: () => unknown
  draw: (context: CanvasRenderingContext2D) => void
  click?: (x: number, y: number) => void
  update?: (dt: number, input: Input) => void
  onPanel: (x: number, y: number) => boolean
  every?: boolean
  under?: boolean
  bounds?: (() => Rect | null | undefined) | null
  frame?: ScreenFrame | null
  hotspots?: Hotspots | null
}

export class SeatScreen extends Screen {
  declare bounds: (() => Rect | null | undefined) | null
  declare frame: ScreenFrame | null
  declare drawScreen: (context: CanvasRenderingContext2D) => void

  /**
   * @param parts
   * @param parts.shown Whether the screen shows now
   * @param parts.draw `draw(context)`, in the original's screen coordinates
   * @param parts.click `click(x, y)`, a click off the panel (optional)
   * @param parts.update `update(dt, input)`, a step while it shows (optional)
   * @param parts.onPanel `onPanel(x, y)`: whether a point is on the HUD's panel (the game's)
   * @param parts.every Takes every click, the panel's too (optional)
   * @param parts.under Drawn under the HUD, as the consoles and the factory desk are (optional)
   * @param parts.bounds `bounds()`: the rectangle the screen covers, framed (optional: no frame)
   * @param parts.frame The frame drawn round it (optional)
   * @param parts.hotspots Its buttons (Tenkai's Hotspots), given its clicks off the panel (optional, in
   *   place of `click`)
   */
  constructor ({ shown, draw, click, update, onPanel, every = false, under = false, bounds = null, frame = null, hotspots = null }: SeatScreenParts) {
    super({
      shown,
      through: every ? null : onPanel,
      under,
      hotspots,
      update,
      // Every click that reaches it is the screen's (a miss of its buttons is not the game's)
      modal: true,
      click: click ? (x, y) => { click(x, y); return true } : undefined
    })
    this.bounds = bounds
    this.frame = frame
    this.drawScreen = draw
  }

  background (context: CanvasRenderingContext2D): void {
    this.drawScreen(context)
    const rect = this.frame && this.bounds && this.bounds()
    if (rect && this.frame) this.frame.draw(context, rect)
  }
}
