// The buildings' day, literally (playk240 F_c1c756 and the per-type routines of the table at $C1C7EE), plus the
// half-day workshops (missiles F_c1c93a, satellites F_c1ca0e) and the deep-space ship construction (F_c1cea4).
// Runs after every colony's ColonyDayReference.day, building record by record in their order (0-99). Fields as in
// colonyDay.ts; a building record: { type, armour, buildLeft (0 when built), stage, yardSlot, cell }.
// Not covered here: turrets, anti-missile pods, missile silos, landing pads (combat and ship traffic).

import { OriginalRandom } from './random.ts'
import type { ReferenceEvent, ReferenceFunds } from './colonyDay.ts'

/** A building record: its type, armour, the days left to build, its scaffold stage, its yard slot and cell. */
export interface BuildingRecord {
  type: number
  armour: number
  buildLeft: number
  stage: number
  yardSlot: number
  cell?: number
}

/** A construction yard's slot, or the deep-space ship being built: the ship, its weapons (-1 none), the days left. */
export interface ShipBuild {
  count: number
  ship: number
  weapons: number[]
  daysLeft: number
  oreALeft?: number
  oreBLeft?: number
}

/** The colony as the buildings' day sees it (fields as in colonyDay.ts). */
export interface BuildingsColony {
  counts: Record<number, number>
  records: BuildingRecord[]
  workBits: number
  shortfall: number
  gravityActive: boolean
  enginesOn: boolean
  speed: number
  cpuAir: number
  cpuFood: number
  cpuWater: number
  population: number
  founding: number
  incidentTimer: number
  crime: number
  redrawShields: boolean
  stored: number
  stores: number[]
  deposits: number[]
  hangars?: { armour: number }[][]
  unknownWord11a?: number
  missileOrders: number[]
  missiles: number[]
  satelliteOrders: number
  satellites: number
  shipOrder?: ShipBuild | null
}

/** The world the buildings' day sees. */
export interface BuildingsWorld {
  dayOfYear: number
  blueprints: Set<number>
  commandCentres: number
  yards: (ShipBuild | null)[]
  funds: ReferenceFunds
  events: ReferenceEvent[]
}

/** A ship kind's record, by index. */
export interface ShipTable {
  armour: number
  hardpoints: number
  buildDays: number
  cost: number
  oreA: number
  oreAAmount: number
  oreB: number
  oreBAmount: number
  travelClass: number
}

/** The exported rules' records by index. */
export interface BuildingsTables {
  buildings: Record<number, { armour: number, buildDays: number, buildStages: number }>
  ships: Record<number, ShipTable>
  weaponCost: number[]
  missiles: { cost: number, ore: number, oreAmount: number }[]
}

const BLUE = { SECOND_GEN_MINES: 1, SECOND_GEN_DEEP_BORE: 2, BUILDING_ARMOUR: 7, MISSILE_BAY: 15 }
const T = {
  STORAGE_FACILITY: 3, WEAPONS_FACTORY: 8, MINE: 9, GRAVITY_NULLIFIER: 13, DEEP_BORE: 14, REPAIR: 16, CPU: 21,
  SEISMIC: 22, ENGINES: 23, COMMAND_CENTRE: 25, YARD: 26, STORAGE_TOWER: 31, PROTECTED_STORAGE_TOWER: 34,
  SCREEN_GENERATOR: 11, SECURITY: 40
}
const w = (v: number): number => v & 0xffff

export class BuildingsDayReference {
  declare world: BuildingsWorld
  declare tables: BuildingsTables
  declare random: OriginalRandom

  // tables: the exported rules' records by index: buildings[type] = { armour, buildDays, buildStages },
  // ships[index] = { armour, hardpoints, buildDays, cost (raw word: 65535 for the dock), oreA, oreAAmount, oreB,
  // oreBAmount, travelClass }, weaponCost[16], missiles[11] = { cost, ore, oreAmount }
  constructor (world: BuildingsWorld, tables: BuildingsTables, random = new OriginalRandom()) {
    this.world = world
    this.tables = tables
    this.random = random
  }

  count (colony: BuildingsColony, type: number): number {
    return colony.counts[type] || 0
  }

  understaffed (colony: BuildingsColony, bit: number): boolean {
    return !(colony.workBits & (1 << bit)) && this.random.next(10) >= 4
  }

  day (colony: BuildingsColony): void {
    for (const b of colony.records) {
      if (b.buildLeft) { this.construction(colony, b); continue }
      switch (b.type) {
        case T.MINE: this.mine(colony); break
        case T.DEEP_BORE: this.deepBore(colony); break
        case T.SEISMIC: this.seismic(colony); break
        case T.GRAVITY_NULLIFIER: if (colony.shortfall >= 3) colony.gravityActive = false; break
        case T.ENGINES:
          if (colony.shortfall >= 1) { colony.enginesOn = false; colony.speed = 0xff } else colony.enginesOn = true
          break
        case T.CPU:
          if (colony.cpuAir) colony.cpuAir--
          if (colony.cpuFood) colony.cpuFood--
          if (colony.cpuWater) colony.cpuWater--
          break
        case T.REPAIR: this.repair(colony); break
        case T.YARD: this.yard(colony, b); break
        default: break
      }
    }
  }

  // F_c1c35e: one day off the build; the scaffold picture follows the quarters of the build time; done at 0.
  construction (colony: BuildingsColony, b: BuildingRecord): void {
    b.buildLeft--
    if (b.buildLeft > 0) {
      const quarter = this.tables.buildings[b.type].buildDays >> 2
      let stage = 3
      if (b.buildLeft >= quarter) stage = 2
      if (b.buildLeft >= quarter * 2) stage = 1
      if (b.buildLeft >= quarter * 3) stage = 0
      b.stage = Math.min(stage, this.tables.buildings[b.type].buildStages)
      return
    }
    b.stage = 0
    switch (b.type) {
      case T.CPU:
        colony.population = 50; colony.founding = 0
        colony.cpuAir = 300; colony.cpuFood = 250; colony.cpuWater = 250
        break
      case T.SECURITY:
        colony.incidentTimer = 0
        colony.crime = Math.max(0, colony.crime - 100)
        break
      case T.SCREEN_GENERATOR: colony.redrawShields = true; break
      case T.COMMAND_CENTRE: this.world.commandCentres++; break
      case T.GRAVITY_NULLIFIER: colony.gravityActive = true; break
      default: break
    }
    colony.counts[b.type] = (colony.counts[b.type] || 0) + 1
  }

  // F_c1ccf0: put `amount` ore in store `ore` if the storage holds it; answers what did not fit (0 = all fitted)
  store (colony: BuildingsColony, ore: number, amount: number): number {
    const room = (this.count(colony, T.STORAGE_FACILITY) + 2 * (this.count(colony, T.STORAGE_TOWER) +
      this.count(colony, T.PROTECTED_STORAGE_TOWER))) * 300
    const total = colony.stored + amount
    if (room >= total) { colony.stored = total; colony.stores[ore] += amount; return 0 }
    colony.stored = room
    const over = total - room
    colony.stores[ore] += amount - over
    return over
  }

  // F_c1cc56: every 4th day of the year (every 2nd, the even days, with 2nd generation mines); one unit of one of
  // the first four ores, starting at a random one and taking the next with a deposit left.
  mine (colony: BuildingsColony): void {
    const day = this.world.dayOfYear
    if (this.world.blueprints.has(BLUE.SECOND_GEN_MINES)) { if (day & 1) return } else if (day & 3) return
    if (colony.shortfall >= 9) return
    if (this.understaffed(colony, 1)) return
    this.dig(colony, 0)
  }

  // F_c1cc0c: deep bore mines, every 16th day (8th with the blueprint), ores 4-7
  deepBore (colony: BuildingsColony): void {
    const day = this.world.dayOfYear
    if (this.world.blueprints.has(BLUE.SECOND_GEN_DEEP_BORE)) { if (day & 7) return } else if (day & 15) return
    if (colony.shortfall >= 8) return
    if (this.understaffed(colony, 2)) return
    this.dig(colony, 4)
  }

  dig (colony: BuildingsColony, first: number): void {
    let i = this.random.next(4)
    for (let tries = 0; tries < 4; tries++) {
      if (colony.deposits[first + i] !== 0) {
        colony.deposits[first + i]--
        if (this.store(colony, first + i, 1)) colony.deposits[first + i]++
        return
      }
      i = (i + 1) & 3
    }
  }

  // F_c1cbac: the seismic penetrator, every 16th day, traxium or nexos at random (no second try)
  seismic (colony: BuildingsColony): void {
    if (this.world.dayOfYear & 15) return
    if (colony.shortfall >= 6) return
    if (this.understaffed(colony, 2)) return
    const ore = 8 + this.random.next(2)
    if (colony.deposits[ore] === 0) return
    colony.deposits[ore]--
    if (this.store(colony, ore, 1)) colony.deposits[ore]++
  }

  // F_c1e786: every 8th day, every building's armour +1 up to its full value (+10 with Building Armour), every
  // ship in the hangars +1 up to its type's armour
  repair (colony: BuildingsColony): void {
    if (colony.shortfall >= 19 || (this.world.dayOfYear & 7)) return
    for (const b of colony.records) {
      if (!b.type) continue
      let full = this.tables.buildings[b.type].armour
      if (this.world.blueprints.has(BLUE.BUILDING_ARMOUR)) full += 10
      if (b.armour !== full) b.armour++
    }
    for (const [kind, hangar] of (colony.hangars || []).entries()) {
      const full = this.tables.ships[kind + 1].armour
      for (const ship of hangar) if (ship.armour && ship.armour !== full) ship.armour++
    }
  }

  // F_c1cd2e: a construction yard's day. The slot: { count, ship (index), weapons[6] (-1 none), daysLeft }.
  // The ore quirk is the original's: ore B is taken on the days daysLeft <= its amount, and ore A with it on those
  // days (checked from daysLeft <= A's amount); when B's amount is the larger, A is not taken on the first days.
  yard (colony: BuildingsColony, b: BuildingRecord): void {
    if (colony.shortfall >= 11 || !this.count(colony, T.WEAPONS_FACTORY)) return
    if (this.understaffed(colony, 3)) return
    const slot = this.world.yards[b.yardSlot]
    if (!slot || slot.count <= 0 || slot.count > 127) return
    const ship = this.tables.ships[slot.ship]
    let perDay = ship.cost
    for (const wpn of slot.weapons) if (wpn >= 0) perDay += this.tables.weaponCost[wpn]
    perDay = Math.trunc(perDay / ship.buildDays)
    if (perDay >= this.world.funds.vehicles) return
    let takeA = false
    if (slot.daysLeft <= ship.oreAAmount) {
      if (colony.stores[ship.oreA] === 0) return
      takeA = true
    }
    if (slot.daysLeft <= ship.oreBAmount) {
      if (colony.stores[ship.oreB] === 0) return
      if (takeA) colony.stores[ship.oreA]--
      else colony.unknownWord11a = w((colony.unknownWord11a || 0) - 1) // the original's stale index
      colony.stores[ship.oreB]--
      colony.stored -= 2
    }
    this.world.funds.vehicles = Math.max(0, this.world.funds.vehicles - perDay)
    slot.daysLeft--
    if (slot.daysLeft !== 0) return
    this.world.events.push({ what: 'shipBuilt', ship: slot.ship, weapons: slot.weapons.slice() })
    if (slot.ship === 8) { slot.count = -1; return } // the space dock: made in orbit unless one is there
    slot.daysLeft = ship.buildDays
    slot.count--
    if (slot.count <= 0) slot.count = -1
  }

  // F_c1c93a, at the half-day, every 8th day: each missile type with an order builds one if the weapons factory
  // is there, the type is under its limit, the fund and the ore suffice. Workers: missile silo bit.
  missiles (colony: BuildingsColony): void {
    if (this.world.dayOfYear & 7) return
    if (!this.count(colony, T.WEAPONS_FACTORY)) return
    if (!(colony.workBits & 16) && this.random.next(10) >= 4) return
    const limit = this.world.blueprints.has(BLUE.MISSILE_BAY) ? 20 : 10
    for (let i = 0; i < 11; i++) {
      if (!colony.missileOrders[i]) continue
      if (colony.missiles[i] === limit) continue
      const m = this.tables.missiles[i]
      if (m.cost > this.world.funds.missiles) continue
      if (m.oreAmount > colony.stores[m.ore]) continue
      colony.stores[m.ore] -= m.oreAmount
      colony.stored -= m.oreAmount
      this.world.funds.missiles -= m.cost
      colony.missileOrders[i]--
      colony.missiles[i]++
    }
  }

  // F_c1ca0e, at the half-day, every 16th day: one spy satellite for 10000 from the intelligence fund and 2 barium
  satellites (colony: BuildingsColony): void {
    if (this.world.dayOfYear & 15) return
    if (!this.count(colony, T.WEAPONS_FACTORY) || !colony.satelliteOrders) return
    if (this.world.funds.intelligence < 10000 || colony.stores[2] < 2) return
    colony.stores[2] -= 2
    colony.stored -= 2
    this.world.funds.intelligence -= 10000
    colony.satelliteOrders--
    colony.satellites++
  }

  // F_c1cea4 (called last in the colony's day): the deep-space ship being built at this asteroid.
  // order: { count, ship, weapons[6], daysLeft, oreALeft, oreBLeft }
  deepSpaceShip (colony: BuildingsColony): void {
    const order = colony.shipOrder
    if (!this.count(colony, T.WEAPONS_FACTORY) || !order || order.count <= 0) return
    const ship = this.tables.ships[order.ship]
    let perDay = ship.cost === 0xffff ? 200000 : ship.cost
    for (const wpn of order.weapons) if (wpn >= 0) perDay += this.tables.weaponCost[wpn]
    perDay = Math.trunc(perDay / ship.buildDays)
    if (perDay >= this.world.funds.vehicles) return
    if (order.oreALeft && colony.stores[ship.oreA] === 0) return
    if (order.oreBLeft) {
      if (colony.stores[ship.oreB] === 0) return
      if (order.oreALeft) { order.oreALeft--; colony.stores[ship.oreA]--; colony.stored-- }
      colony.stores[ship.oreB]--; colony.stored--; order.oreBLeft--
    }
    this.world.funds.vehicles = Math.max(0, this.world.funds.vehicles - perDay)
    order.daysLeft--
    if (order.daysLeft !== 0) return
    this.world.events.push({ what: 'shipBuilt', ship: order.ship, weapons: order.weapons.slice() })
    order.count--
    if (order.count > 0) {
      order.daysLeft = ship.buildDays; order.oreALeft = ship.oreAAmount; order.oreBLeft = ship.oreBAmount
    }
  }
}
