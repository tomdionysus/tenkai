// ENGINEERING SECTION: the building chooser. One buildable kind at a time (those whose blueprint is owned), with the
// slots that hold it, its cost, its description and its picture; the arrows step through them; a digit key puts it
// in that slot; EXIT puts it in slot 0 and selects slot 0.

import type { IndexedSurface } from '../../../../index.ts'
import type { RulesData } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

export class EngineeringWindow extends GameWindow {
  declare index: number
  declare menu: RulesData['buildMenu']

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'engineering' })
    this.index = 0
    this.menu = gui.assets.rules.buildMenu
  }

  /** A digit key: the kind into that slot (the page's key code; the engine's key event is no digit). */
  key (code: string | KeyboardEvent): boolean {
    const d = /^Digit(\d)$/.exec(String(code))
    if (d) this.store(Number(d[1]))
    return false
  }

  /** The kinds the player may build now. */
  get kinds (): string[] {
    const owned = new Set(this.state.corporation.blueprints)
    return this.menu.filter((m) => !m.needsBlueprint || owned.has(m.needsBlueprint)).map((m) => m.building)
  }

  get kind (): string {
    const k = this.kinds
    return k[((this.index % k.length) + k.length) % k.length]
  }

  openWith (): void {
    const keys = this.state.corporation.quickKeys
    const at = this.kinds.indexOf(keys[this.gui.view.slot])
    this.index = at >= 0 ? at : 0
    this.show()
  }

  acts (): WindowActs {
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
  store (slot: number): void {
    this.session.act({ type: 'quickKey', key: slot, name: this.kind })
  }

  content (s: IndexedSurface): void {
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
