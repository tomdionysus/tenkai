// The original's play-screen widgets (widgets.json, from the program's table) placed in a window of any size: the
// top bar's buttons keep their place at the left, the sidebar's (panel, order buttons) keep theirs against the top
// right and the radar against the bottom right, the map window (the whole width below the bar) and the scroll
// strips along its edges grow with it. Rectangles are { x, y, width, height }.

import type { Box, Widget } from '../common/types.ts'
import type { Layout } from './Layout.ts'

/** The options of {@link Widgets}. */
export interface WidgetsOptions {
  table: Record<number, Widget>
  layout: Layout
}

export class Widgets {
  declare table: Record<number, Widget>
  declare layout: Layout

  /**
   * @param options
   * @param options.table The widgets by index (Assets.widgets)
   * @param options.layout
   */
  constructor ({ table, layout }: WidgetsOptions) {
    this.table = table
    this.layout = layout
  }

  static get MENTAT () { return 1 }
  static get OPTIONS () { return 2 }
  static get NAME () { return 3 }
  static get REPAIR () { return 4 }
  static get ITEM_PICTURE () { return 5 }
  static get PICTURE () { return 6 }
  static get CANCEL () { return 7 }
  static get ITEM_STATUS () { return 7 }
  static get ORDERS (): number[] { return [8, 9, 10, 11] }
  static get SCROLL_UP () { return 39 }
  static get SCROLL_RIGHT () { return 40 }
  static get SCROLL_LEFT () { return 41 }
  static get SCROLL_DOWN () { return 42 }
  static get MAP () { return 43 }
  static get RADAR () { return 44 }

  /** A widget's rectangle in the window. */
  rect (index: number): Box {
    const w = this.table[index]
    if (!w) return { x: 0, y: 0, width: 0, height: 0 }
    const W = this.layout.width
    const H = this.layout.height
    const right = W - Widgets.WIDTH
    const bottom = H - Widgets.HEIGHT
    switch (index) {
      case Widgets.MAP: return this.layout.map
      case Widgets.SCROLL_UP: return { x: 0, y: w.y, width: this.layout.map.width, height: w.height }
      case Widgets.SCROLL_RIGHT: return { x: W - w.width, y: w.y, width: w.width, height: H - w.y }
      case Widgets.SCROLL_LEFT: return { x: w.x, y: w.y, width: w.width, height: H - w.y }
      case Widgets.SCROLL_DOWN: return { x: 0, y: w.y + bottom, width: this.layout.map.width, height: w.height }
      case Widgets.RADAR: return { x: w.x + right, y: w.y + bottom, width: w.width, height: w.height }
      default:
        // The sidebar's widgets keep to the right edge; the top bar's to the left
        return { x: w.x >= Widgets.SIDEBAR ? w.x + right : w.x, y: w.y, width: w.width, height: w.height }
    }
  }

  // The original's screen, and where its sidebar starts
  static get WIDTH () { return 320 }
  static get HEIGHT () { return 200 }
  static get SIDEBAR () { return 240 }
}
