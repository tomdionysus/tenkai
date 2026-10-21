// WEAPONEERING SECTION, opened by a click on a missile silo: the eleven warheads one at a time (those needing a
// blueprint only once it is owned), each with its name, picture, cost, description and how many are being built.
// The arrows step through them, 19 orders one more (at most 10 of a kind, 20 with the missile bay extension), 41
// clears this kind's orders. While any of the kind is ordered the strip below says why it is not being built, or that
// all is well.

import type { IndexedSurface } from '../../../../index.ts'
import type { ColonyView, MilitaryMissile } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

/** A warhead as the window lists it: military.json's, with its name. */
export interface Warhead extends MilitaryMissile {
  name: string
}

export class WeaponeeringWindow extends GameWindow {
  declare index: number
  declare warheads: Warhead[]

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'weaponeering' })
    this.index = 0
    this.warheads = Object.entries(gui.assets.military.missiles)
      .map(([name, m]): Warhead => Object.assign({ name }, m))
      .sort((a, b) => a.warhead - b.warhead)
  }

  /** Where the strip line sits, and the ore name on it. */
  static get STRIP (): { frameY: number, x: number, y: number, oreX: number } {
    return { frameY: 168, x: 8, y: 175, oreX: 140 }
  }

  openWith (): void {
    this.index = 0
    this.show()
  }

  get colony (): ColonyView | null {
    const a = this.state.watching
    return a && a.colony ? a.colony : null
  }

  /** Whether a warhead may be built now (its blueprint owned, if it needs one). */
  available (i: number): boolean {
    const w = this.warheads[i]
    return !w.blueprint || this.state.corporation.blueprints.includes(w.blueprint)
  }

  /** The next warhead one way or the other that may be built. */
  step (by: number): void {
    let i = this.index
    do i = (i + by + this.warheads.length) % this.warheads.length
    while (!this.available(i))
    this.index = i
  }

  acts (): WindowActs {
    const order = (what: 'order' | 'clear'): void => {
      const a = this.state.watching
      if (a) this.session.act({ type: 'missile', slot: a.slot, do: what, missile: this.index })
    }
    return {
      35: () => this.step(1),
      36: () => this.step(-1),
      19: () => order('order'),
      41: () => order('clear')
    }
  }


  content (s: IndexedSurface): void {
    const c = this.colony
    if (!c) return
    const strip = WeaponeeringWindow.STRIP
    this.gui.art.frame(s, 'statusStrip', 0, strip.frameY, this.gui.frame)
    const i = this.index
    const w = this.warheads[i]
    const ordered = c.missileOrders[i] || 0
    this.gui.blocks.draw(s, 'weaponeering', {
      param1: 78 + 2 * i,
      param2: 79 + 2 * i,
      param3: w.cost,
      param4: ordered
    })
    const picture = this.gui.pictures.get('space.missile' + (i + 1))
    if (picture) this.gui.pictures.draw(s, 'space.missile' + (i + 1), 192, 82 - picture.surface.height, { map: this.gui.art.upWindow })
    if (ordered) this.strip(s, w, c)
  }

  /** Why this warhead is not being built, or that it is. */
  strip (s: IndexedSurface, w: Warhead, c: ColonyView): void {
    const strip = WeaponeeringWindow.STRIP
    let text = 155
    let colour = 7
    if (this.built('WEAPONS FACTORY')) {
      const ore = this.gui.assets.rules.ores[w.ore].index
      if (c.stores[ore] <= w.oreAmount) {
        this.write(this.text(107 + ore), strip.oreX, strip.y, { colour: 7 })
        text = 157
      } else if (w.cost < this.state.corporation.funds.MISSILES) {
        text = 170
        colour = 11
      } else text = 104
    }
    this.write(this.text(text), strip.x, strip.y, { colour })
  }
}
