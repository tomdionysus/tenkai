import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { PanelData } from './types.ts'

/**
 * The panel over the playfields, in the hero's sprites: the flask of energy at the bottom left, emptying from the top
 * a row for every 2 points lost; the four item slots at the top left, each showing what it holds; the arrow under the
 * chosen slot. The pictures are in sprite colours 1 to 3, shown in the colours of the sprite pair that carries them.
 */
export class Panel {
  /** Energy when full */
  static readonly FULL = 80
  /** The flask's size; its sheet holds the full flask, then the empty one */
  static readonly FLASK_W = 32
  static readonly FLASK_H = 41
  /** An item's icon */
  static readonly ICON_W = 16
  static readonly ICON_H = 20
  /** The colours each sprite pair shows colours 1 to 3 in: the first pair carries the flask, the arrow and the
   * first two slots, the second pair the last two */
  static readonly PAIR_COLOURS = [[0, 17, 18, 19], [0, 21, 22, 23]]

  declare layout: PanelData
  declare flask: IndexedSurface
  declare icons: IndexedSheet
  declare arrow: IndexedSurface

  constructor ({ layout, flask, icons, arrow }: { layout: PanelData, flask: IndexedSurface, icons: IndexedSheet, arrow: IndexedSurface }) {
    this.layout = layout
    this.flask = flask
    this.icons = icons
    this.arrow = arrow
  }

  /** Rows of the flask emptied at an energy. */
  static emptied (energy: number): number {
    return Math.floor((Panel.FULL - Math.max(0, energy)) / 2)
  }

  /** Draw the panel for the hero's energy, the items in the slots (icon numbers, null for none) and the chosen
   * slot. */
  draw (frame: IndexedSurface, energy: number, items: Array<number | null>, chosen: number): void {
    const [first, second] = Panel.PAIR_COLOURS
    const { flask, slots, arrow } = this.layout
    const emptied = Math.min(Panel.FLASK_H, Panel.emptied(energy))
    frame.blit(this.flask, { sx: Panel.FLASK_W, w: Panel.FLASK_W, h: emptied, dx: flask.x, dy: flask.y, key: 0, map: first })
    frame.blit(this.flask, { sy: emptied, w: Panel.FLASK_W, h: Panel.FLASK_H - emptied, dx: flask.x, dy: flask.y + emptied, key: 0, map: first })
    slots.forEach((slot, i) => {
      const item = items[i]
      if (item !== null && item !== undefined) this.icons.draw(frame, item, slot.x, slot.y, { key: 0, map: i < 2 ? first : second })
    })
    frame.blit(this.arrow, { dx: slots[chosen].x, dy: arrow.y, key: 0, map: first })
  }
}
