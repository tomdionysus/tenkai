// The starport's words where a factory's button would be (OpenDUNE's action panel for a starport): with an order
// on its way, the frigate's arrival countdown (in its delivery ticks); else the frigate awaiting an order.

import type { IndexedSurface } from '../../../index.ts'
import type { BuildOptions, StructureSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import type { PanelArt } from './PanelArt.ts'

/** The options of a {@link StarportPanel}. */
export interface StarportPanelOptions {
  widgets: Widgets
  art: PanelArt
  strings: string[]
}

export class StarportPanel {
  declare widgets: Widgets
  declare art: PanelArt
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, art, strings }: StarportPanelOptions) {
    this.widgets = widgets
    this.art = art
    this.strings = strings
  }

  // DUNE.ENG's Frigate in orbit and awaiting order., Frigate Arrival in T-minus %d
  static get FRIGATE_AWAITING () { return 160 }
  static get FRIGATE_ARRIVAL () { return 161 }
  static get LINE () { return 8 }

  draw (frame: IndexedSurface, s: StructureSnapshot): void {
    const ir = this.widgets.rect(Widgets.ITEM_PICTURE)
    const o: Partial<BuildOptions> = s.options || {}
    const text = o.pending ? (this.strings[StarportPanel.FRIGATE_ARRIVAL] || '').replace('%d', String(o.timeLeft)) : this.strings[StarportPanel.FRIGATE_AWAITING] || ''
    this.art.lines(frame, text, ir.x + 2, ir.y + 2, StarportPanel.LINE)
  }
}
