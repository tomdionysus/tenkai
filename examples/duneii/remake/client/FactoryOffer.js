// What the factory window offers for a structure (its model, apart from the window's drawing): the items it may
// build (the server's mask) and those waiting on an upgrade, each with its cost, in the original's order (a yard's
// slab and wall first, then by the table's priority); the one chosen and the strip's first slot; for a starport,
// CHOAM's stock at today's prices, the number of each picked (+ while there is stock and the credits last, -),
// what is spent so far, and the order to send.

export class FactoryOffer {
  /**
   * @param {object} options
   * @param {object[]} options.structures The structure table
   * @param {object[]} options.units The unit table
   * @param {Battle} options.battle The player's credits
   * @param {number} options.slots The strip's slots
   */
  constructor ({ structures, units, battle, slots }) {
    this.structures = structures
    this.units = units
    this.battle = battle
    this.slots = slots
    this.structure = null
    this.items = []
    this.selected = 0
    this.base = 0
    this.spent = 0
    this.yard = false
    this.starport = false
  }

  static get CONSTRUCTION_YARD () { return 8 }
  static get STARPORT () { return 11 }
  static get TYPES () { return 32 }
  // A yard's slab and wall come first
  static get FIRST () { return 100 }
  static get LAST_FIRST () { return 1 }
  static get WAITING () { return -1 }

  /** The offer for a structure: whether there is anything in it. */
  open (structure) {
    const yard = structure.type === FactoryOffer.CONSTRUCTION_YARD
    const starport = structure.type === FactoryOffer.STARPORT
    const info = (type) => (yard ? this.structures[type] : this.units[type])
    const options = structure.options || { mask: 0, waiting: 0 }
    const items = []
    for (let i = 0; i < FactoryOffer.TYPES; i++) {
      let available = options.mask & (1 << i) ? 1 : options.waiting & (1 << i) ? FactoryOffer.WAITING : 0
      if (!available || !info(i)) continue
      // A starport's: as many as CHOAM has, at its price
      if (starport && available > 0) available = options.stock[i]
      const cost = starport ? options.prices[i] : info(i).buildCredits
      items.push({ type: i, info: info(i), available, cost, amount: 0, priority: yard && i <= FactoryOffer.LAST_FIRST ? FactoryOffer.FIRST : info(i).sortPriority })
    }
    if (!items.length) return false
    items.sort((a, b) => b.priority - a.priority)
    this.items = items
    this.yard = yard
    this.starport = starport
    this.spent = 0
    this.selected = Math.max(0, items.findIndex((i) => i.type === structure.objectType))
    this.base = Math.max(0, this.selected - this.slots + 1)
    this.structure = structure
    return true
  }

  close () {
    this.structure = null
    this.starport = false
    this.spent = 0
  }

  get item () {
    return this.items[this.selected]
  }

  /** The item chosen, the strip scrolled to show it. */
  select (index) {
    if (index < 0 || index >= this.items.length) return
    this.selected = index
    if (this.selected < this.base) this.base = this.selected
    if (this.selected >= this.base + this.slots) this.base = this.selected - this.slots + 1
  }

  /** Build This: the chosen item, when it may be built now (null for one waiting on an upgrade). */
  choice () {
    const item = this.item
    return item && item.available === 1 ? { order: 'choose', structure: this.structure.id, item: item.type } : null
  }

  /** The starport's + and -: one more of the chosen unit (while CHOAM has one and the credits last), or one fewer. */
  more (step) {
    const item = this.item
    if (!item || item.available <= 0) return
    if (step > 0 && (item.amount >= item.available || this.spent + item.cost > this.battle.credits)) return
    if (step < 0 && item.amount === 0) return
    item.amount += step
    this.spent += step * item.cost
  }

  /** The starport's Send Order: the units picked (null when none). */
  purchase () {
    const items = this.items.filter((i) => i.amount > 0).map((i) => ({ item: i.type, amount: i.amount }))
    return items.length ? { order: 'purchase', structure: this.structure.id, items } : null
  }

  /** The upgrade's cost as the window shows it: half the structure's, when it can be upgraded now at full hit points. */
  upgradeCost () {
    const s = this.structure
    const info = s && this.structures[s.type]
    if (!info || !s.upgradeTimeLeft || s.upgrading || s.hp < info.hitpoints) return 0
    return info.buildCredits >> 1
  }
}
