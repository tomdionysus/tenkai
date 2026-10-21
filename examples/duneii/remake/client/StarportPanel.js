// The starport's words where a factory's button would be (OpenDUNE's action panel for a starport): with an order
// on its way, the frigate's arrival countdown (in its delivery ticks); else the frigate awaiting an order.

import { Widgets } from './Widgets.js'

export class StarportPanel {
  /**
   * @param {object} options
   * @param {Widgets} options.widgets
   * @param {PanelArt} options.art
   * @param {object} options.strings DUNE.ENG
   */
  constructor ({ widgets, art, strings }) {
    this.widgets = widgets
    this.art = art
    this.strings = strings
  }

  // DUNE.ENG's Frigate in orbit and awaiting order., Frigate Arrival in T-minus %d
  static get FRIGATE_AWAITING () { return 160 }
  static get FRIGATE_ARRIVAL () { return 161 }
  static get LINE () { return 8 }

  draw (frame, s) {
    const ir = this.widgets.rect(Widgets.ITEM_PICTURE)
    const o = s.options || {}
    const text = o.pending ? (this.strings[StarportPanel.FRIGATE_ARRIVAL] || '').replace('%d', o.timeLeft) : this.strings[StarportPanel.FRIGATE_AWAITING] || ''
    text.split('\r').forEach((line, k) => this.art.left(frame, line, ir.x + 2, ir.y + 2 + k * StarportPanel.LINE))
  }
}
