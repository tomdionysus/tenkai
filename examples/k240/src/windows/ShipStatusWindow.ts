// SHIP STATUS: a ship's name as the title, its ARMOUR now and at most (with its shields), its SPEED, its FLEET and
// the equipment on its HARDPOINTS. The original opens it from the fleets window (a right click on a ship of the
// list); any button closes it.

import type { IndexedSurface, TextValues } from '../../../../index.ts'
import { GameWindow } from '../GameWindow.ts'
import type { GameWindowOptions, WindowActs } from '../GameWindow.ts'
import { ShipCatalogue } from '../ShipCatalogue.ts'
import type { WindowShip } from '../types.ts'

export class ShipStatusWindow extends GameWindow {
  declare ships: ShipCatalogue
  declare ship: WindowShip | null

  constructor ({ gui, name = 'shipStatus' }: GameWindowOptions) {
    super({ gui, name })
    this.ships = new ShipCatalogue({ rules: gui.assets.rules })
    this.ship = null
    // The title bar's text is the ship's name (the descriptor's text is patched in the original)
    // Its descriptor and title are screens.json's
    const d = this.descriptor!
    this.descriptor = Object.assign({}, d, { title: Object.assign({}, d.title!, { text: -1 }) })
  }

  openWith ({ ship }: { ship?: WindowShip | null }): void {
    if (!ship) return
    this.ship = ship
    this.show()
  }

  acts (): WindowActs {
    const acts: WindowActs = {}
    // Its descriptor has its buttons
    for (const b of this.descriptor!.buttons!) acts[b.icon] = () => this.close()
    return acts
  }

  /** The ship as the state has it now (a ship over an asteroid or in space by its id; one from a hangar as given). */
  get current (): WindowShip | null {
    const s = this.ship
    if (!s || s.id === undefined) return s
    return (this.state.ships || []).find((x) => x.id === s.id) || s
  }

  /** The number of the player's fleet a ship is in, or 0. */
  fleetOf (ship: WindowShip): number {
    const f = (this.state.fleets || []).find((x) => x.ships.some((s) => s.id === ship.id))
    return f ? f.number : 0
  }

  title (): string {
    const s = this.current
    return s ? this.text(this.ships.nameText(s.kind)) : ''
  }

  content (s: IndexedSurface): void {
    const ship = this.current
    if (!ship) return
    const k = this.ships.kind(ship.kind)
    const values: TextValues = {
      param1: ship.armour,
      param2: this.ships.armour(ship.kind, ship.weapons),
      param3: k ? k.speed : 0,
      param4: this.fleetOf(ship)
    }
    for (let i = 0; i < 6; i++) values['hardpoints[' + i + ']'] = this.ships.weaponText((ship.weapons || [])[i] ?? -1)
    this.gui.blocks.draw(s, 'shipStatus', values)
  }
}
