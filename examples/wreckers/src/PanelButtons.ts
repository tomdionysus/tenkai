// The HUD panel's buttons (Tenkai's Hotspots, by box), live on every screen, in the panel's own coordinates: the
// droid slots (16 by 15 each: slot 1 at (8, 136), 2 at (8, 160), then along the bottom alternating rows), the
// scanner panel (the original's hotspot 10) and the lifeforce panel (11) (notes/ui.md). The server decides what
// each does (common/SeatKeys.ts); the page's part is a slot at the factory desk and the scanner's next battlepod.

import { Hotspots } from '../../../index.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'
import type { SeatScreens } from './SeatScreens.ts'

/** The parts of a {@link PanelButtons}. */
export interface PanelButtonsParts {
  layout: Layout
  slots: number[][]
  pressSlot: (n: number) => void
  orders: Orders
  seatScreens: SeatScreens
}

export class PanelButtons {
  declare layout: Layout
  declare spots: Hotspots

  /**
   * @param parts
   * @param parts.layout A click in block coordinates as the panel's own
   * @param parts.slots The slots' [x, y], slot 1 first
   * @param parts.pressSlot `pressSlot(n)`
   * @param parts.orders
   * @param parts.seatScreens The scanner panel with the scanner showing is the next battlepod
   */
  constructor ({ layout, slots, pressSlot, orders, seatScreens }: PanelButtonsParts) {
    this.layout = layout
    this.spots = new Hotspots()
    slots.forEach(([x, y], i) => this.spots.add({ box: { x, y, width: 16, height: 15 }, onClick: () => pressSlot(i + 1) }))
    this.spots.add({
      box: { x: 178, y: 160, width: 30, height: 31 },
      onClick: () => {
        if (seatScreens.scanner.showing) seatScreens.result(seatScreens.scanner.open())
        orders.key('scannerPanel')
      }
    })
    this.spots.add({ box: { x: 267, y: 149, width: 21, height: 20 }, onClick: () => orders.key('menuPanel') })
  }

  /** Whether a point in block coordinates is on the panel. */
  onPanel (x: number, y: number): boolean {
    return !!this.layout.onPanel(x, y)
  }

  /** A click in block coordinates: to the panel's buttons when it is on the panel. */
  click (x: number, y: number): boolean {
    const p = this.layout.onPanel(x, y)
    if (p) this.spots.click(p.x, p.y)
    return !!p
  }
}
