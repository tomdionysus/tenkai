// The colony's day, literally as the original computes it for one of the player's asteroids (playk240 F_c1da20 and
// the routines it calls, in that order). A reference to compare the remake against, not the remake's shape: it
// keeps the original's word arithmetic, its order of random draws and its quirks. notes/rules.md explains each step.
//
// The colony is a plain object (the asteroid record's fields by name; the offsets are in notes/rules.md):
//   population, maxPopulation (computed), radiation, radiationEvents, deposits[10], stores[10], stored,
//   airStore, foodStore, waterStore, powerStore, airMade, airUsed, foodMade, foodUsed, waterMade, waterUsed,
//   powerMade, powerUsed, shortfall, workersSpare, workBits, strikeDays, crime, incidentTimer, virus,
//   powerHalvedDays, gravityActive, speed (byte), cpuAir, cpuFood, cpuWater, missiles[11], missilesLoaded,
//   counts: { [buildingType]: completed buildings of that type },
//   records: [{ type, building (true when complete) }] the 100 building records, plus `nextRecord` (the first
//            record of the next asteroid, which the power count reads as a 101st: an original overrun).
// The world: { dayOfYear, money, funds: { construction, vehicles, intelligence, missiles }, blueprints (Set of
// owned numbers), messageCooldown, events: [] } and an OriginalRandom.

import { OriginalRandom } from './random.ts'

/** A building record of the asteroid's: its type, and whether it is complete. */
export interface ColonyRecord {
  type: number
  building: boolean
}

/** A ship of the colony's, as the thefts see it. */
export interface ReferenceShip {
  code: number
  stolen?: boolean
}

/** The colony: the asteroid record's fields by name. */
export interface ReferenceColony {
  population: number
  crime: number
  deposits: number[]
  counts: Record<number, number>
  radiationEvents: number
  radiation: number
  virus: boolean
  shortfall: number
  airStore: number
  foodStore: number
  waterStore: number
  powerStore: number
  powerUsed: number
  cpuAir: number
  cpuFood: number
  cpuWater: number
  strikeDays: number
  incidentTimer: number
  powerHalvedDays: number
  gravityActive: boolean
  speed: number
  missiles: number[]
  records: ColonyRecord[]
  nextRecord?: ColonyRecord
  ships?: ReferenceShip[]
  airMade?: number
  airUsed?: number
  foodMade?: number
  foodUsed?: number
  waterMade?: number
  waterUsed?: number
  powerMade?: number
  workersSpare?: number
  workBits?: number
  redrawShields?: boolean
  missilesLoaded?: number
}

/** Something the reference raised: a message, a report, a ship built, the transporter. */
export interface ReferenceEvent {
  what: string
  text?: number
  days?: number
  people?: number
  amount?: number
  missile?: number
  ship?: number
  blueprint?: number
  weapons?: number[]
  asteroid?: unknown
  deliversBlueprints?: boolean
}

/** The four funds, by the original's names. */
export interface ReferenceFunds {
  construction: number
  vehicles: number
  intelligence: number
  missiles: number
}

/** The world the colony's day sees. */
export interface ColonyDayWorld {
  dayOfYear: number
  money: number
  funds: ReferenceFunds
  blueprints: Set<number>
  messageCooldown: number
  events: ReferenceEvent[]
}

const T = {
  LIVING_QUARTERS: 1, POWER_STORE: 2, SOLAR_PANEL: 5, DECONTAMINATION: 6, SOLAR_GENERATOR: 7, MINE: 9,
  SCREEN_GENERATOR: 11, GRAVITY_NULLIFIER: 13, DEEP_BORE: 14, MISSILE_SILO: 15, LIFE_SUPPORT: 20, CPU: 21,
  SEISMIC: 22, ENGINES: 23, POWERPLANT: 24, COMMAND_CENTRE: 25, YARD: 26, SOLAR_MATRIX: 29, RESIBLOCK: 30,
  PROTECTED_SOLAR_MATRIX: 32, PROTECTED_RESIBLOCK: 33, MEDICAL: 35, ENV_CTRL: 36, PROTECTED_ENV_CTRL: 37,
  HYDROPONICS: 38, HYDRATION: 39, SECURITY: 40
}
// Power is handed out in this order (types; the table at $C28A60) at these daily uses (by type - 1, $C28A38)
const POWER_ORDER = [21, 24, 1, 30, 2, 3, 5, 7, 29, 32, 31, 36, 37, 27, 15, 20, 39, 38, 25, 11, 6, 16, 33, 34, 35,
  19, 18, 28, 17, 26, 8, 9, 14, 40, 22, 4, 10, 13, 12, 23]
const POWER_USE = [0, 0, 1, 3, 0, 3, 0, 2, 1, 0, 0, 1, 0, 2, 0, 0, 2, 3, 5, 2, 0, 3, 0, 0, 3, 2, 0, 2, 0, 2, 2, 0,
  5, 4, 1, 0, 3, 2, 1, 2]
const DEATH_PERCENT = [0, 10, 11, 13, 14, 17, 20, 25, 33, 50, 100]
const BLUEPRINT = { POWER_AMPLIFIER: 21, HI_ENERGY_STORES: 12 }

const w = (v: number): number => v & 0xffff
const sw = (v: number): number => ((v & 0xffff) ^ 0x8000) - 0x8000
const sb = (v: number): number => ((v & 0xff) ^ 0x80) - 0x80

export class ColonyDayReference {
  declare world: ColonyDayWorld
  declare random: OriginalRandom

  constructor (world: ColonyDayWorld, random = new OriginalRandom()) {
    this.world = world
    this.random = random
  }

  count (colony: ReferenceColony, type: number): number {
    return colony.counts[type] || 0
  }

  // F_c1da20, the part for one living colony (the caller skips destroyed asteroids, non-colonies, asteroids in
  // stasis and colonies still being founded; a colony with nobody left is handed to F_c1bb4e instead).
  day (colony: ReferenceColony): void {
    if (colony.population === 0) {
      this.world.events.push({ what: 'colonyEmpty' })
      return
    }
    this.world.money += w(colony.population * 2 + 100)
    // (every 20th count of colony.counter20 the original also runs F_c16214 here: not decoded)
    this.radiationLevel(colony)
    this.populationChange(colony)
    this.air(colony)
    this.food(colony)
    this.water(colony)
    this.power(colony)
    this.workers(colony)
    this.security(colony)
  }

  // F_c1d1f4 + F_c1d21a: the radiation level 0-10 shown as 0-100 %.
  radiationLevel (colony: ReferenceColony): void {
    const d = colony.deposits
    let level = Math.trunc(d[1] / 100) & 0xff // asteros deposit / 100
    let trax = sb(d[8] & 0xff) >> 1 // asr.b #1 of the low byte, then bset #0
    trax = (trax | 1) & 0xff
    level = (level + trax + (d[9] & 0xff) + (colony.radiationEvents & 0xff)) & 0xff
    if (colony.shortfall < 20) {
      level = sb(level - 3 * this.count(colony, T.DECONTAMINATION))
      if (level < 0) level = 0
    }
    if (sb(level) >= 11) level = 10
    colony.radiation = level & 0xff
  }

  maxPopulation (colony: ReferenceColony): number {
    return this.count(colony, T.CPU) * 100 + this.count(colony, T.LIVING_QUARTERS) * 50 +
      (this.count(colony, T.RESIBLOCK) + this.count(colony, T.PROTECTED_RESIBLOCK)) * 150
  }

  // F_c1d264
  populationChange (colony: ReferenceColony): void {
    const most = this.maxPopulation(colony)
    let pop = colony.population
    if (pop === 0) return
    if (pop <= 30 && this.world.messageCooldown === 0) {
      let text = 450 // food
      if (colony.foodStore !== 0) {
        text = 259 // water
        if (colony.waterStore !== 0) {
          text = 449 // air
          if (colony.airStore !== 0) text = 355
        }
      }
      this.world.events.push({ what: 'message', text })
      this.world.messageCooldown = 10
    }
    if (this.random.next(10) < 6) pop++
    if (this.random.next(10) === 0) pop--
    if (colony.virus) {
      if (Math.trunc((pop + 50) / 100) > this.count(colony, T.MEDICAL)) pop -= 2
      else colony.virus = false
    }
    let index = sb(colony.radiation) - (colony.shortfall >= 16 ? 0 : this.count(colony, T.MEDICAL))
    if (index < 0) index = 0
    const chance = DEATH_PERCENT[index]
    if (chance >= this.random.next(100)) pop--
    if (sw(most) < sw(pop)) pop = most
    colony.population = sw(pop) < 0 ? 0 : w(pop)
  }

  // F_c1d720, F_c1d794, F_c1d810: made, used (one each per colonist), stored up to a cap; a shortfall kills.
  air (colony: ReferenceColony): void {
    const made = (colony.shortfall >= 25 ? 0 : this.count(colony, T.LIFE_SUPPORT)) * 500 +
      this.count(colony, T.CPU) * colony.cpuAir
    colony.airMade = w(made)
    colony.airUsed = colony.population
    const left = colony.airStore + made - colony.population
    if (left < 0) {
      colony.airStore = 0
      colony.crime = w(colony.crime + 2)
      colony.population = w(colony.population - w(-left))
      if (sw(colony.population) < 0) { colony.population = 0; colony.airUsed = 0 }
      return
    }
    const cap = this.count(colony, T.CPU) * 1000 +
      (this.count(colony, T.ENV_CTRL) + this.count(colony, T.PROTECTED_ENV_CTRL)) * 5000
    colony.airStore = w(cap >= left ? left : cap)
  }

  food (colony: ReferenceColony): void {
    this.consumable(colony, 'food', colony.shortfall >= 23 ? 0 : this.count(colony, T.HYDROPONICS) * 400,
      colony.cpuFood, 10)
  }

  water (colony: ReferenceColony): void {
    this.consumable(colony, 'water', colony.shortfall >= 24 ? 0 : this.count(colony, T.HYDRATION) * 500,
      colony.cpuWater, 5)
  }

  consumable (colony: ReferenceColony, name: 'food' | 'water', plant: number, cpuRate: number, divisor: number): void {
    const made = plant + this.count(colony, T.CPU) * cpuRate
    colony[`${name}Made`] = w(made)
    colony[`${name}Used`] = colony.population
    const left = colony[`${name}Store`] + made - colony.population
    if (left < 0) {
      colony[`${name}Store`] = 0
      colony.crime = w(colony.crime + 2)
      const dead = Math.trunc(w(-left) / divisor) + 1
      colony.population = w(colony.population - dead)
      if (sw(colony.population) < 0) { colony.population = 0; colony[`${name}Used`] = 0 }
      return
    }
    const cap = this.count(colony, T.CPU) * 1000 +
      (this.count(colony, T.ENV_CTRL) + this.count(colony, T.PROTECTED_ENV_CTRL)) * 600
    colony[`${name}Store`] = w(cap >= left ? left : cap)
  }

  // F_c1d88c: production, then each type in the power order takes its share; the first type that cannot be served
  // and every type after it go without (shortfall = 40 - its place in the order).
  power (colony: ReferenceColony): void {
    const blue = this.world.blueprints
    let panels = this.count(colony, T.SOLAR_PANEL) * 2
    let generators = this.count(colony, T.SOLAR_GENERATOR) * 4
    let matrices = (this.count(colony, T.SOLAR_MATRIX) + this.count(colony, T.PROTECTED_SOLAR_MATRIX)) * 8
    if (blue.has(BLUEPRINT.POWER_AMPLIFIER)) { panels *= 2; generators *= 2; matrices *= 2 }
    let plants = 0
    if (colony.deposits[1] !== 0) {
      if ((this.world.dayOfYear & 3) === 0) colony.deposits[1]--
      plants = this.count(colony, T.POWERPLANT) * 32
    }
    let made = w(panels + generators + matrices + plants + this.count(colony, T.CPU) * 8)
    if (colony.powerHalvedDays) { colony.powerHalvedDays--; made = w(sw(made) >> 1) }
    colony.powerMade = made
    let left = sw(made + colony.powerStore)

    let screens = 0
    let gravity = 0
    let engines = 0
    const records = colony.records.concat([colony.nextRecord || { type: 0, building: false }])
    for (const r of records.slice(0, 101)) {
      if (!r.building || !r.type) continue
      if (r.type === T.SCREEN_GENERATOR) screens += 7
      if (r.type === T.GRAVITY_NULLIFIER && colony.gravityActive) gravity += 4
      if (r.type === T.ENGINES) engines += sb(colony.speed + 2)
    }
    colony.powerUsed = 0
    let failedAt = -1
    POWER_ORDER.forEach((type, place) => {
      let use: number
      if (type === T.SCREEN_GENERATOR) use = screens
      else if (type === T.GRAVITY_NULLIFIER) use = gravity
      else if (type === T.ENGINES) use = engines
      else {
        const each = POWER_USE[type - 1]
        const n = this.count(colony, type)
        if (!each || !n) return
        use = w(n * each)
      }
      colony.powerUsed = w(colony.powerUsed + use)
      if (failedAt >= 0) return
      left = sw(left - use)
      if (left < 0) failedAt = place
    })
    if (failedAt < 0) {
      if (colony.shortfall) { colony.redrawShields = true; colony.shortfall = 0 }
      let cap = this.count(colony, T.POWER_STORE) * 200
      if (blue.has(BLUEPRINT.HI_ENERGY_STORES)) cap *= 2
      cap += this.count(colony, T.CPU) * 50
      colony.powerStore = w(cap >= left ? left : cap)
    } else {
      colony.shortfall = 40 - failedAt
      colony.redrawShields = true
      colony.powerStore = 0
    }
  }

  // F_c1d6ba: eight workers for each working building, served in this order; a short group works only 4 days in
  // 10 (the buildings themselves roll that).
  workers (colony: ReferenceColony): void {
    let bits = 0xff
    let spare = colony.population
    const groups: [number, number[]][] = [[1, [T.MINE]], [2, [T.DEEP_BORE, T.SEISMIC]], [3, [T.YARD]], [4, [T.MISSILE_SILO]],
      [5, [T.COMMAND_CENTRE]]]
    for (const [bit, types] of groups) {
      const n = types.reduce((s, t) => s + this.count(colony, t), 0)
      spare = sw(spare - w(n << 3))
      if (spare < 0) bits &= ~(1 << bit)
    }
    colony.workersSpare = spare
    if (colony.strikeDays) { bits = 0; colony.strikeDays-- }
    colony.workBits = bits & 0xff
  }

  // F_c1d342 and F_c1d612: the crime level and its incidents.
  security (colony: ReferenceColony): void {
    let level
    const over = sw(colony.population - 50)
    if (over > 0 && Math.trunc(over / 100) > this.count(colony, T.SECURITY)) level = colony.crime + 1
    else { level = colony.crime - 1; if (level < 0) level = 0 }
    if (level >= 310) level = 310
    colony.crime = level
    if (level < 40) { colony.incidentTimer = 0; return }
    colony.incidentTimer = (colony.incidentTimer - 1) & 0xff
    if (sb(colony.incidentTimer) < 0) { colony.incidentTimer = this.random.next(30) + 30; return }
    if (colony.incidentTimer !== 0) return
    const R = this.random
    if (level < 100) {
      if (R.next(2) !== 0) return this.strike(colony, R.next(20) + 10)
      return this.theft(R.next(90) * 100 + 1000)
    }
    if (level < 200) {
      const roll = R.next(3)
      if (roll === 0) return this.theft(w(R.next(400) * 100 + 10000))
      if (roll === 1) return this.strike(colony, R.next(70) + 30)
      return this.desertion(colony, R.next(10) + 5)
    }
    if (level < 300) {
      const roll = R.next(4)
      if (roll === 0) return this.theft(R.next(500) * 100 + 50000)
      if (roll === 1) return this.desertion(colony, R.next(20) + 10)
      if (roll === 2) return this.missileTheft(colony)
      return this.shipTheft(colony, [2, 4, 4, 4])
    }
    const roll = R.next(5)
    if (roll === 0) return this.theft(R.next(400) * 1000 + 100000)
    if (roll === 1) return this.desertion(colony, R.next(20) + 10)
    if (roll === 2) return this.shipTheft(colony, [2, 3, 4, 0x37])
    if (roll === 3) return this.missileTheft(colony)
    return this.blueprintTheft()
  }

  strike (colony: ReferenceColony, days: number): void {
    colony.strikeDays = days & 0xff
    this.world.events.push({ what: 'report', text: 350, days })
  }

  desertion (colony: ReferenceColony, people: number): void {
    if (colony.population < 50) return
    colony.population = w(colony.population - people)
    this.world.events.push({ what: 'report', text: 351, people })
  }

  // F_c1d612: taken from the money first, then the funds in order; the report shows what came out of the last
  // purse touched (not the total), or the whole of everything when there was not enough.
  theft (amount: number): void {
    const wd = this.world
    const purses = ['construction', 'vehicles', 'intelligence', 'missiles'] as const
    const everything = wd.money + purses.reduce((s, p) => s + wd.funds[p], 0)
    let shown = amount
    if (amount <= wd.money) wd.money -= amount
    else {
      let rest = amount - wd.money
      wd.money = 0
      let done = false
      for (const p of purses) {
        if (rest <= wd.funds[p]) { wd.funds[p] -= rest; shown = rest; done = true; break }
        rest -= wd.funds[p]
        wd.funds[p] = 0
      }
      if (!done) shown = everything
    }
    wd.events.push({ what: 'report', text: 349, amount: shown })
  }

  missileTheft (colony: ReferenceColony): void {
    let i = this.random.next(9)
    for (let k = 0; k < 3; k++, i++) {
      if (colony.missiles[i] > 0 || (k === 0 && colony.missiles[i] !== 0)) {
        colony.missiles[i] = 0
        colony.missilesLoaded = 0
        this.world.events.push({ what: 'report', text: 352, missile: 78 + 2 * i })
        return
      }
    }
  }

  shipTheft (colony: ReferenceColony, codes: number[]): void {
    const ship = (colony.ships || []).find((s) => codes.includes(s.code))
    if (!ship) return
    ship.stolen = true
    this.world.events.push({ what: 'report', text: 353, ship: ship.code })
  }

  blueprintTheft (): void {
    const owned: number[] = []
    for (let n = 1; n <= 34; n++) if (this.world.blueprints.has(n)) owned.push(n)
    if (!owned.length) return
    const n = owned[this.random.next(owned.length)]
    this.world.blueprints.delete(n)
    this.world.events.push({ what: 'report', text: 419, blueprint: n })
  }
}
