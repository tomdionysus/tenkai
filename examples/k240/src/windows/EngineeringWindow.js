// ENGINEERING SECTION: the building chooser. One buildable kind at a time (those whose blueprint is owned), with the
// slots that hold it, its cost, its description and its picture; the arrows step through them; a digit key puts it
// in that slot; EXIT puts it in slot 0 and selects slot 0.

import { GameWindow } from '../GameWindow.js'

export class EngineeringWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'engineering' })
    this.index = 0
    this.menu = gui.assets.rules.buildMenu
  }

  /** The kinds the player may build now. */
  get kinds () {
    const owned = new Set(this.state.corporation.blueprints)
    return this.menu.filter((m) => !m.needsBlueprint || owned.has(m.needsBlueprint)).map((m) => m.building)
  }

  get kind () {
    const k = this.kinds
    return k[((this.index % k.length) + k.length) % k.length]
  }

  openWith () {
    const keys = this.state.corporation.quickKeys
    const at = this.kinds.indexOf(keys[this.gui.view.slot])
    this.index = at >= 0 ? at : 0
    this.show()
  }

  acts () {
    return {
      35: () => { this.index++ },
      36: () => { this.index-- },
      10: () => {
        this.store(0)
        this.gui.view.slot = 0
        this.close()
      }
    }
  }

  /** The kind shown put in a slot. */
  store (slot) {
    this.session.act({ type: 'quickKey', key: slot, name: this.kind })
  }

  /** A digit: the kind into that slot. */
  key (code) {
    const d = /^Digit(\d)$/.exec(code)
    if (d) this.store(Number(d[1]))
  }

  content (s) {
    const name = this.kind
    const rules = this.gui.assets.rules.buildings[name]
    const keys = this.state.corporation.quickKeys
    const slots = keys.map((k, i) => (k === name ? i : -1)).filter((i) => i >= 0)
    this.gui.blocks.draw(s, 'engineering', {
      param1: name,
      param2: rules.description,
      param3: rules.cost,
      slotList: slots.length ? '(' + slots.join(',') + ')' : ''
    })
    const entry = Object.values(this.gui.pictures.groups.surface.buildings).find((b) => b.name === name)
    if (entry) this.gui.pictures.place(s, entry.picture, 192, rules.cells === 4 ? 98 : 104, { map: this.gui.art.upWindow })
  }
}
