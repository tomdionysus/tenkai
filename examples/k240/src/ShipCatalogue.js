// What the ship windows look up about the player's ships and their equipment (rules.json): a kind by name or by its
// place in the original's table, its name's text, a hardpoint's equipment by name or number and its text, which
// equipment the player may fit (some need a blueprint), and a ship's armour with its shields.

export class ShipCatalogue {
  /**
   * @param {object} options
   * @param {object} options.rules rules.json
   */
  constructor ({ rules }) {
    this.ships = rules.ships
    this.weapons = rules.weapons
    this.blueprints = rules.blueprints
    this.byIndex = []
    for (const [name, k] of Object.entries(this.ships)) this.byIndex[k.index] = Object.assign({ name }, k)
    this.weaponNames = []
    for (const [name, w] of Object.entries(this.weapons)) this.weaponNames[w.index] = name
  }

  // The texts: the ships' names from 126 (the space dock's is 173), the equipment's from 135; 158 is empty
  static get SHIP_TEXT () { return 126 }
  static get DOCK_TEXT () { return 173 }
  static get WEAPON_TEXT () { return 135 }
  static get EMPTY_TEXT () { return 158 }
  static get DOCK () { return 'ORBITAL SPACE DOCK' }

  kind (name) {
    const k = this.ships[name]
    return k ? Object.assign({ name }, k) : null
  }

  /** The text number of a kind's name. */
  nameText (name) {
    const k = this.ships[name]
    if (!k) return 0
    return name === ShipCatalogue.DOCK ? ShipCatalogue.DOCK_TEXT : ShipCatalogue.SHIP_TEXT + k.index
  }

  /** An equipment's number (0-15) by name, or -1. */
  weapon (name) {
    const w = this.weapons[name]
    return w ? w.index : -1
  }

  /** The text number of a hardpoint's equipment (by name or number), or the empty text. */
  weaponText (w) {
    const i = typeof w === 'number' ? w : this.weapon(w)
    return i >= 0 ? ShipCatalogue.WEAPON_TEXT + i : ShipCatalogue.EMPTY_TEXT
  }

  /** Whether the player may fit an equipment: those with a blueprint of their name need it owned. */
  available (name, owned) {
    return !this.blueprints[name] || owned.has(name)
  }

  /** A kind's armour with its shields' bonus. */
  armour (name, weapons) {
    const k = this.ships[name]
    let armour = k ? k.armour : 0
    for (const w of weapons || []) if (this.weapons[w]) armour += this.weapons[w].armourBonus
    return armour
  }

  /** A kind's price for one (the space dock's word -1 is 200000). */
  cost (name) {
    const k = this.ships[name]
    if (!k) return 0
    return k.cost === 0xffff ? 200000 : k.cost
  }
}
