// What the SHIP YARD and the space dock's window share (the original's ship yard layout): a kind of ship at a time,
// its wire plan with the equipment fitted on its hardpoints, its numbers beside it (LENGTH, ARMOUR, SPEED, BUILD
// TIME, ORE NEEDED, COST, HARDPOINTS); below, eight pieces of equipment a page (two pages; those the player may not
// fit left out), the one chosen named with its price. A click on a piece chooses it, a click on a hardpoint fits it
// there (or takes off what is there); 25 steps how many to build, 24 the page, 41 clears, 36/35 the kind; EXIT
// orders them. A subclass gives the kinds, how many at most, what may be fitted and the order sent.

import { Hotspots } from '../../../../index.ts'
import { GameWindow } from '../GameWindow.js'
import { ShipCatalogue } from '../ShipCatalogue.js'
import { ShipPlan } from '../ShipPlan.js'

export class ShipDesignWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'shipYard' })
    this.ships = new ShipCatalogue({ rules: gui.assets.rules })
    this.plan = new ShipPlan({ pictures: gui.pictures, ships: this.ships, ores: gui.assets.rules.ores, map: gui.art.upWindow })
    this.kindAt = 0
    this.reset()
  }

  // The equipment's pictures: where each of the page's eight stands (its bottom left), 24 x 32 to click
  static get EQUIPMENT () { return [[8, 164], [36, 164], [64, 164], [92, 164], [8, 194], [36, 194], [64, 194], [92, 194]] }
  // The chosen piece's name and price
  static get CHOSEN () { return { x: 182, price: 282, y: 183 } }
  static get STRIPS () { return [['yardStrip', 0, 136], ['frame9by3', 176, 176]] }

  reset () {
    this.count = 0
    this.chosen = -1
    this.page = 0
    this.fitted = [-1, -1, -1, -1, -1, -1]
  }

  /** The kinds offered (names), in the order 36/35 step through. */
  get kinds () {
    return []
  }

  /** How many may be ordered at once. */
  get most () {
    return this.gui.session.state.corporation.blueprints.includes('CONSTRUCTION DROIDS') ? 6 : 3
  }

  get kind () {
    const k = this.kinds
    return k.length ? k[((this.kindAt % k.length) + k.length) % k.length] : null
  }

  /** Whether a piece of equipment (0-15) is offered for this kind. */
  offered (n) {
    const owned = new Set(this.state.corporation.blueprints)
    return this.ships.available(this.ships.weaponNames[n], owned)
  }

  acts () {
    return {
      35: () => this.step(1),
      36: () => this.step(-1),
      25: () => { this.count = this.count >= this.most ? 0 : this.count + 1 },
      24: () => {
        this.page = 1 - this.page
        this.chosen = -1
      },
      41: () => this.reset(),
      10: () => {
        if (this.count) this.order()
        this.close()
      }
    }
  }

  step (by) {
    this.kindAt += by
    this.reset()
  }

  /** The order sent on EXIT (override). */
  order () {}

  /** The equipment's names fitted, by hardpoint. */
  get weapons () {
    return this.fitted.slice(0, this.ships.kind(this.kind).hardpoints).filter((n) => n >= 0).map((n) => this.ships.weaponNames[n])
  }

  press (x, y) {
    const pieces = ShipDesignWindow.EQUIPMENT
    for (let i = 0; i < pieces.length; i++) {
      const [px, py] = pieces[i]
      if (Hotspots.inside({ x: px, y: py - 32, width: 24, height: 32 }, x, y)) {
        const n = i + this.page * 8
        this.chosen = this.offered(n) ? n : -1
        if (this.chosen >= 0) this.gui.effect(4)
        return
      }
    }
    const h = this.plan.hardpointAt(this.kind, x, y)
    if (h < 0) return
    if (this.fitted[h] >= 0) this.fitted[h] = -1
    else if (this.chosen >= 0) this.fitted[h] = this.chosen
    else return
    this.gui.effect(4)
  }

  content (s) {
    for (const [name, x, y] of ShipDesignWindow.STRIPS) this.gui.art.frame(s, name, x, y, this.gui.frame)
    const name = this.kind
    if (!name) return
    this.plan.draw(s, name, this.fitted)
    ShipDesignWindow.EQUIPMENT.forEach(([x, y], i) => {
      const n = i + this.page * 8
      if (!this.offered(n)) return
      const p = this.gui.pictures.get(ShipPlan.equipment(n))
      if (p) this.gui.pictures.draw(s, ShipPlan.equipment(n), x, y - p.h, { map: this.gui.art.upWindow })
    })
    if (this.chosen >= 0) {
      const c = ShipDesignWindow.CHOSEN
      this.write(this.text(ShipCatalogue.WEAPON_TEXT + this.chosen), c.x, c.y, { colour: 12 })
      this.write(String(this.ships.weapons[this.ships.weaponNames[this.chosen]].cost), c.price, c.y, { colour: 11 })
    }
    this.spec(s, this.plan.values(name, this.fitted, Math.max(1, this.count)))
  }

  /** The numbers beside the plan: the original's block, with how many, and the cost of one with its equipment. */
  spec (s, v) {
    const hardpoints = {}
    v.hardpointTexts.forEach((t, i) => { hardpoints['hardpoints[' + i + ']'] = t })
    this.gui.blocks.draw(s, 'shipYard', Object.assign({
      'yard.name': v.text,
      'yard.count': this.count,
      'yard.length': v.length,
      'yard.armour': v.armour,
      'yard.shielded': v.shielded,
      'yard.speed': v.speed,
      'yard.days': v.days,
      'yard.oreAText': v.oreAText,
      'yard.oreA': v.oreAAmount,
      'yard.oreBText': v.oreBText,
      'yard.oreB': v.oreBAmount,
      'yard.cost': v.cost,
      'yard.equipment': v.equipment,
      'yard.total': v.each,
      'yard.hardpoints': v.hardpoints
    }, hardpoints))
  }
}
