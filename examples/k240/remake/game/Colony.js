// A colony on an asteroid: its buildings, its people and what keeps them (air, food, water, power: made, used and
// stored), the ore in store, its crime and the incidents it brings, the missiles and satellites it builds and holds,
// and its hangar of small ships. The player's colonies and the aliens' are both Colonies; what the aliens do with
// theirs is their race's.

import { Building } from './Building.js'

export class Colony {
  /**
   * @param {object} options
   * @param {string} options.owner 'player' or 'alien'
   * @param {Catalogue} options.catalogue
   */
  constructor ({ owner, catalogue }) {
    this.owner = owner
    this.catalogue = catalogue
    this.buildings = []
    this.population = 0
    /** Days still to found it (a C.P.U. or an alien start going up): no colony's day until then. */
    this.founding = 0
    this.radiation = 0
    this.stores = new Array(10).fill(0)
    this.air = { made: 0, used: 0, stored: 0 }
    this.food = { made: 0, used: 0, stored: 0 }
    this.water = { made: 0, used: 0, stored: 0 }
    this.power = { made: 0, used: 0, stored: 0 }
    /** 0, or 40 less the place in the power order where the power ran out: buildings past it go without. */
    this.shortfall = 0
    this.redrawScreens = true
    this.spareWorkers = 0
    /** Which groups of workplaces have their people (bits 1-5: mines, deep mines, yards, silos, command). */
    this.workBits = 0xff
    this.strikeDays = 0
    this.crime = 0
    this.incidentTimer = 0
    this.halvedPowerDays = 0
    /** The C.P.U.'s air, food and water a day, falling one a day. */
    this.cpu = { air: 0, food: 0, water: 0 }
    this.missiles = new Array(11).fill(0)
    this.missileOrders = new Array(11).fill(0)
    this.launchQueue = new Array(11).fill(0)
    this.missileTarget = null
    this.satellitesOrdered = 0
    this.satellites = 0
    this.satelliteTarget = null
    /** The hangar: up to 20 each of the fighters, eagles and scouts, each { type, armour, weapons }. */
    this.hangar = { 'ASSAULT FIGHTER': [], 'COMBAT EAGLE': [], SCOUTSHIP: [] }
    /** The space dock's job: { ship, weapons, count, days, oreA, oreB } or null. */
    this.dockJob = null
    this.meteors = { left: 0, days: 0 }
    /** Hits from enemy ships' surface weapons since a building last took a blast. */
    this.surfaceHits = 0
    /** Damage taken since it was last looked at (the aliens' revenge). */
    this.damageTaken = 0
    /** Incoming missiles the anti-missile pods have yet to show their flashes for. */
    this.podFlashes = 0
  }

  /** Completed buildings of a kind (not those that never finish: a kind with no build time). */
  count (type) {
    let n = 0
    for (const b of this.buildings) if (b.type === type && b.built && !b.uncounted) n++
    return n
  }

  /** Completed buildings of a kind by name (the player's kinds). */
  countOf (name) {
    return this.count(this.catalogue.type(name))
  }

  building (id) {
    return this.buildings.find((b) => b.id === id) || null
  }

  /** A building put up (under construction for its days). */
  add (building) {
    this.buildings.push(building)
    this.redrawScreens = true
    return building
  }

  remove (building) {
    const i = this.buildings.indexOf(building)
    if (i >= 0) this.buildings.splice(i, 1)
    this.redrawScreens = true
  }

  /** The ore in store, all kinds together. */
  get stored () {
    return this.stores.reduce((a, b) => a + b, 0)
  }

  /** How much ore the storage buildings hold in all. */
  get storage () {
    const per = this.catalogue.rules.colony.storagePerBuilding
    let room = 0
    for (const [name, n] of Object.entries(per)) room += this.countOf(name) * n
    return room
  }

  /** The most people the housing holds. */
  get housing () {
    let most = 0
    for (const [name, n] of Object.entries(this.catalogue.rules.colony.housing)) most += this.countOf(name) * n
    return most
  }

  /** Whether a building works with the colony's power: the shortfall below its threshold (40 less its place). */
  powered (type) {
    const place = this.catalogue.powerOrder.indexOf(type)
    return this.shortfall < 40 - place
  }

  save () {
    const out = Object.assign({}, this)
    delete out.catalogue
    out.buildings = this.buildings.map((b) => b.save())
    return out
  }

  static load (saved, catalogue) {
    const c = new Colony({ owner: saved.owner, catalogue })
    Object.assign(c, saved, { catalogue })
    c.buildings = saved.buildings.map((b) => Building.load(b))
    return c
  }
}
