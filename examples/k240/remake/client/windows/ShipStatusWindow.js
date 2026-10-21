// SHIP STATUS: a ship's name as the title, its ARMOUR now and at most (with its shields), its SPEED, its FLEET and
// the equipment on its HARDPOINTS. The original opens it from the fleets window (a right click on a ship of the
// list); any button closes it.

import { GameWindow } from '../GameWindow.js'
import { ShipCatalogue } from '../ShipCatalogue.js'

export class ShipStatusWindow extends GameWindow {
  constructor ({ gui, name = 'shipStatus' }) {
    super({ gui, name })
    this.ships = new ShipCatalogue({ rules: gui.assets.rules })
    this.ship = null
    // The title bar's text is the ship's name (the descriptor's text is patched in the original)
    this.descriptor = Object.assign({}, this.descriptor, { title: Object.assign({}, this.descriptor.title, { text: -1 }) })
  }

  openWith ({ ship }) {
    if (!ship) return
    this.ship = ship
    this.show()
  }

  acts () {
    const acts = {}
    for (const b of this.descriptor.buttons) acts[b.icon] = () => this.close()
    return acts
  }

  /** The ship as the state has it now (a ship over an asteroid or in space by its id; one from a hangar as given). */
  get current () {
    const s = this.ship
    if (!s || s.id === undefined) return s
    return (this.state.ships || []).find((x) => x.id === s.id) || s
  }

  /** The number of the player's fleet a ship is in, or 0. */
  fleetOf (ship) {
    const f = (this.state.fleets || []).find((x) => x.ships.some((s) => s.id === ship.id))
    return f ? f.number : 0
  }

  title () {
    const s = this.current
    return s ? this.text(this.ships.nameText(s.kind)) : ''
  }

  content (s) {
    const ship = this.current
    if (!ship) return
    const k = this.ships.kind(ship.kind)
    const values = {
      param1: ship.armour,
      param2: this.ships.armour(ship.kind, ship.weapons),
      param3: k ? k.speed : 0,
      param4: this.fleetOf(ship)
    }
    for (let i = 0; i < 6; i++) values['hardpoints[' + i + ']'] = this.ships.weaponText((ship.weapons || [])[i] ?? -1)
    this.gui.blocks.draw(s, 'shipStatus', values)
  }
}
