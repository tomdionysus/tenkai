// The ship's plan the ship yard, the space dock and their queue windows show (the original's ship spec panel): the
// kind's wire plan at (16, 8), the equipment chosen drawn on its hardpoints, the ship itself top right, and the
// numbers the windows write beside it (armour with the shields, speed, days, ores, costs).

import { Hotspots } from '../../../index.js'
import { ShipCatalogue } from './ShipCatalogue.js'

export class ShipPlan {
  /**
   * @param {object} options
   * @param {Pictures} options.pictures
   * @param {ShipCatalogue} options.ships
   * @param {object} options.ores rules.json's ores (their texts from 107 by their number)
   * @param {object} options.map The window's colour map for game pictures (their colours 16 up)
   */
  constructor ({ pictures, ships, ores, map }) {
    this.pictures = pictures
    this.ships = ships
    this.ores = ores
    this.map = map
    this.types = pictures.groups.space.types
  }

  static get ORE_TEXT () { return 107 }
  static get PLAN () { return { x: 16, y: 8 } }
  // The ship's picture top right: the place its bottom goes, as the original's
  static get SHIP () { return { x: 282, y: 30 } }

  /**
   * The hardpoints' places on each kind's plan, by the kind's place in the table (the original's, from 1): the top
   * left of the box (x + 4 .. x + 28, y - 12 .. y + 20) and of the equipment's picture (x + 4, y + 18 - height).
   */
  static get HARDPOINTS () {
    return {
      1: [[46, 50]],
      2: [[19, 80], [79, 80]],
      3: [[41, 51]],
      4: [[27, 51], [53, 41], [79, 51]],
      5: [[38, 46], [63, 46], [36, 82], [65, 82]],
      6: [[20, 15], [87, 15]],
      7: [[38, 25], [63, 25], [24, 51], [77, 51], [26, 78], [75, 78]],
      8: [[14, 106], [36, 106], [58, 106], [80, 106]]
    }
  }

  /** The hardpoints' places of a kind. */
  hardpoints (name) {
    const k = this.ships.kind(name)
    return (k && ShipPlan.HARDPOINTS[k.index]) || []
  }

  /** The hardpoint under a point, or -1. */
  hardpointAt (name, x, y) {
    const list = this.hardpoints(name)
    for (let i = 0; i < list.length; i++) {
      const [hx, hy] = list[i]
      if (Hotspots.inside({ x: hx + 4, y: hy - 12, width: 24, height: 32 }, x, y)) return i
    }
    return -1
  }

  /** An equipment's picture name (0-15). */
  static equipment (n) {
    return 'space.shipPart' + (n + 1)
  }

  /**
   * The plan drawn: the wire plan, the equipment on its hardpoints ([number or -1] by hardpoint), the ship.
   * @param {IndexedSurface} s
   * @param {string} name The kind
   * @param {number[]} fitted
   */
  draw (s, name, fitted) {
    const k = this.ships.kind(name)
    if (!k) return
    this.pictures.draw(s, 'wireplan.' + k.index, ShipPlan.PLAN.x, ShipPlan.PLAN.y)
    this.hardpoints(name).forEach(([hx, hy], i) => {
      const n = fitted[i]
      if (n === undefined || n < 0) return
      const p = this.pictures.get(ShipPlan.equipment(n))
      if (p) this.pictures.draw(s, ShipPlan.equipment(n), hx + 4, hy + 18 - p.h, { map: this.map })
    })
    this.ship(s, k)
  }

  /** The ship itself top right (facing 4), as the original places each width; the big ones are not drawn. */
  ship (s, k) {
    const t = this.types[k.code]
    if (!t || t.widthWords >= 5) return
    const name = t.frames[4 % t.frames.length]
    const p = this.pictures.get(name)
    if (!p) return
    let { x, y } = ShipPlan.SHIP
    if (t.widthWords !== 1) {
      x -= 8
      y += 2
      if (k.name === 'TERMINATOR') y += 6
    }
    this.pictures.draw(s, name, x, y - p.h, { map: this.map })
  }

  /**
   * The numbers about a kind with its equipment and how many: { name, text, length, armour, shielded, speed, days,
   * hardpoints, oreA, oreAText, oreAAmount, oreB, ..., cost, equipment, each, total }.
   */
  values (name, fitted, count = 1) {
    const k = this.ships.kind(name)
    if (!k) return null
    const weapons = fitted.filter((n) => n >= 0).map((n) => this.ships.weaponNames[n])
    const equipment = weapons.reduce((sum, w) => sum + this.ships.weapons[w].cost, 0)
    const cost = this.ships.cost(name)
    const oreText = (ore) => (this.ores[ore] ? ShipPlan.ORE_TEXT + this.ores[ore].index : 0)
    return {
      name,
      text: this.ships.nameText(name),
      length: k.length,
      armour: k.armour,
      shielded: this.ships.armour(name, weapons),
      speed: k.speed,
      days: k.buildDays,
      hardpoints: k.hardpoints,
      oreA: k.oreA,
      oreAText: oreText(k.oreA),
      oreAAmount: k.oreAAmount,
      oreB: k.oreB,
      oreBText: oreText(k.oreB),
      oreBAmount: k.oreBAmount,
      cost,
      equipment,
      each: cost + equipment,
      total: (cost + equipment) * count,
      weapons,
      hardpointTexts: Array.from({ length: 6 }, (_, i) => (fitted[i] !== undefined && fitted[i] >= 0 ? ShipCatalogue.WEAPON_TEXT + fitted[i] : ShipCatalogue.EMPTY_TEXT))
    }
  }
}
