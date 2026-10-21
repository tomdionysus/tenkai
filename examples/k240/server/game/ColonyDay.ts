// A day in one of a corporation's colonies, in the original's order and arithmetic (its random draws in the same
// order, so a game from the same seed goes the same way): the colony's income, the radiation, the people born and
// dying, the air, food and water made and used, the power made and handed out, the workers placed, and the crime
// with what it brings (strikes, thefts, deserters, stolen missiles, ships and blueprints).

import type { Catalogue } from '../../common/Catalogue.ts'
import type { Random } from '../../common/Random.ts'
import type { FundName, MessageFields } from '../../common/types.ts'
import type { ColonyAsteroid } from './Asteroid.ts'
import type { Colony } from './Colony.ts'
import type { Corporation } from './Corporation.ts'

const word = (v: number): number => v & 0xffff
const signedWord = (v: number): number => ((v & 0xffff) ^ 0x8000) - 0x8000
const signedByte = (v: number): number => ((v & 0xff) ^ 0x80) - 0x80

/** Whose a colony is: its asteroid's Corporation. */
export type CorporationOf = (asteroid: ColonyAsteroid) => Corporation

/** A message for a colony's corporation. */
export type ColonyTell = (message: MessageFields, corporation: Corporation) => void

/** The options of a {@link ColonyDay}: one corporation for every colony, or `corporationOf`. */
export interface ColonyDayOptions {
  catalogue: Catalogue
  random: Random
  corporation?: Corporation | null
  corporationOf?: CorporationOf
  tell: ColonyTell
  steal?: (asteroid: ColonyAsteroid, names: string[]) => string | null
}

/** The building types a colony's day looks at, by a short name. */
export interface ColonyDayTypes {
  livingQuarters: number
  powerStore: number
  solarPanel: number
  decontamination: number
  solarGenerator: number
  mine: number
  screenGenerator: number
  nullifier: number
  deepBore: number
  missileSilo: number
  lifeSupport: number
  cpu: number
  seismic: number
  engines: number
  powerplant: number
  commandCentre: number
  yard: number
  solarMatrix: number
  resiblock: number
  protectedSolarMatrix: number
  protectedResiblock: number
  medical: number
  environment: number
  protectedEnvironment: number
  hydroponics: number
  hydration: number
  security: number
}

export class ColonyDay {
  declare catalogue: Catalogue
  declare random: Random
  declare corporationOf: CorporationOf
  declare tell: ColonyTell
  declare steal: (asteroid: ColonyAsteroid, names: string[]) => string | null
  declare T: ColonyDayTypes
  /** Each player's building kind's power use, by type. */
  declare powerUse: number[]
  declare deathPercent: number[]

  /**
   * @param options
   * @param options.catalogue
   * @param options.random
   * @param options.corporation Whose money and blueprints (one for every colony), or
   * @param options.corporationOf Whose a colony is: (asteroid) answers its Corporation
   * @param options.tell A message for the colony's corporation: ({ text, asteroid, amount, ... }, corporation)
   * @param options.steal Ships flown off: (asteroid, ship names) answers the ship's name or null
   */
  constructor ({ catalogue, random, corporation = null, corporationOf = () => ColonyDay.only(corporation), tell, steal = () => null }: ColonyDayOptions) {
    this.catalogue = catalogue
    this.random = random
    this.corporationOf = corporationOf
    this.tell = tell
    this.steal = steal
    const t = (name: string): number => catalogue.type(name)
    this.T = {
      livingQuarters: t('LIVING QUARTERS'),
      powerStore: t('POWER STORE'),
      solarPanel: t('SOLAR PANEL'),
      decontamination: t('DECONTAMINATION FILTER'),
      solarGenerator: t('SOLAR GENERATOR'),
      mine: t('MINE'),
      screenGenerator: t('SCREEN GENERATOR'),
      nullifier: t('GRAVITY NULLIFIER'),
      deepBore: t('DEEP BORE MINE'),
      missileSilo: t('MISSILE SILO'),
      lifeSupport: t('LIFE SUPPORT'),
      cpu: t('C.P.U.'),
      seismic: t('SEISMIC PENETRATOR'),
      engines: t('ASTEROID ENGINES'),
      powerplant: t('POWERPLANT'),
      commandCentre: t('COMMAND CENTRE'),
      yard: t('CONSTRUCTION YARD'),
      solarMatrix: t('SOLAR MATRIX'),
      resiblock: t('RESIBLOCK'),
      protectedSolarMatrix: t('PROTECTED SOLAR MATRIX'),
      protectedResiblock: t('PROTECTED RESIBLOCK'),
      medical: t('MEDICAL CENTRE'),
      environment: t('ENVIRONMENT CONTROL'),
      protectedEnvironment: t('PROTECTED ENV/CTRL'),
      hydroponics: t('HYDROPONICS'),
      hydration: t('HYDRATION PLANT'),
      security: t('SECURITY CENTRE')
    }
    this.powerUse = []
    for (const b of catalogue.buildings) if (b && !b.alien) this.powerUse[b.type] = b.powerUse || 0
    this.deathPercent = catalogue.rules.colony.radiationDeathPercent
  }

  /**
   * One day of a colony: 'empty' when it has no people.
   * @param asteroid Its asteroid (deposits, radiation from events, virus, engines, nullifier)
   * @param dayOfYear
   */
  day (asteroid: ColonyAsteroid, dayOfYear: number): 'empty' | null {
    const colony = asteroid.colony
    if (colony.population === 0) return 'empty'
    this.corporationOf(asteroid).money += word(colony.population * 2 + 100)
    this.radiation(asteroid)
    this.people(asteroid)
    this.air(asteroid)
    this.consumable(asteroid, 'food', this.T.hydroponics, 400, 23, 10)
    this.consumable(asteroid, 'water', this.T.hydration, 500, 24, 5)
    this.powerDay(asteroid, dayOfYear)
    this.workers(colony)
    this.security(asteroid)
    return null
  }

  radiation (asteroid: ColonyAsteroid): void {
    const colony = asteroid.colony
    const d = asteroid.deposits
    let level = Math.trunc(d[1] / 100) & 0xff
    const traxium = ((signedByte(d[8] & 0xff) >> 1) | 1) & 0xff
    level = (level + traxium + (d[9] & 0xff) + (asteroid.radiation & 0xff)) & 0xff
    if (colony.shortfall < 20) {
      level = signedByte(level - 3 * colony.count(this.T.decontamination))
      if (level < 0) level = 0
    }
    if (signedByte(level) >= 11) level = 10
    colony.radiation = level & 0xff
  }

  people (asteroid: ColonyAsteroid): void {
    const colony = asteroid.colony
    const most = colony.housing
    let people = colony.population
    if (people === 0) return
    const corporation = this.corporationOf(asteroid)
    if (people <= 30 && corporation.lowPopulationWarning === 0) {
      let text = 450
      if (colony.food.stored !== 0) {
        text = 259
        if (colony.water.stored !== 0) {
          text = 449
          if (colony.air.stored !== 0) text = 355
        }
      }
      this.tell({ text, asteroid: asteroid.name }, this.corporationOf(asteroid))
      corporation.lowPopulationWarning = 10
    }
    if (this.random.next(10) < 6) people++
    if (this.random.next(10) === 0) people--
    const medical = colony.count(this.T.medical)
    if (asteroid.virus) {
      if (Math.trunc((people + 50) / 100) > medical) people -= 2
      else asteroid.virus = false
    }
    let index = signedByte(colony.radiation) - (colony.shortfall >= 16 ? 0 : medical)
    if (index < 0) index = 0
    if (this.deathPercent[index] >= this.random.next(100)) people--
    if (signedWord(most) < signedWord(people)) people = most
    colony.population = signedWord(people) < 0 ? 0 : word(people)
  }

  /** The air: what life support and the C.P.U. make, what everyone breathes; a shortage kills all it lacks. */
  air (asteroid: ColonyAsteroid): void {
    const colony = asteroid.colony
    const made = (colony.shortfall >= 25 ? 0 : colony.count(this.T.lifeSupport)) * 500 + colony.count(this.T.cpu) * colony.cpu.air
    colony.air.made = word(made)
    colony.air.used = colony.population
    const left = colony.air.stored + made - colony.population
    if (left < 0) {
      colony.air.stored = 0
      colony.crime = word(colony.crime + 2)
      colony.population = word(colony.population - word(-left))
      if (signedWord(colony.population) < 0) {
        colony.population = 0
        colony.air.used = 0
      }
      return
    }
    const cap = colony.count(this.T.cpu) * 1000 + (colony.count(this.T.environment) + colony.count(this.T.protectedEnvironment)) * 5000
    colony.air.stored = word(Math.min(left, cap))
  }

  /** Food or water: as the air, but a shortage kills a part of what it lacks. */
  consumable (asteroid: ColonyAsteroid, name: 'food' | 'water', plantType: number, perPlant: number, stopAt: number, divisor: number): void {
    const colony = asteroid.colony
    const plant = colony.shortfall >= stopAt ? 0 : colony.count(plantType) * perPlant
    const made = plant + colony.count(this.T.cpu) * colony.cpu[name]
    const store = colony[name]
    store.made = word(made)
    store.used = colony.population
    const left = store.stored + made - colony.population
    if (left < 0) {
      store.stored = 0
      colony.crime = word(colony.crime + 2)
      colony.population = word(colony.population - (Math.trunc(word(-left) / divisor) + 1))
      if (signedWord(colony.population) < 0) {
        colony.population = 0
        store.used = 0
      }
      return
    }
    const cap = colony.count(this.T.cpu) * 1000 + (colony.count(this.T.environment) + colony.count(this.T.protectedEnvironment)) * 600
    store.stored = word(Math.min(left, cap))
  }

  /** The power made, then handed out in the power order; the first kind that cannot be served sets the shortfall. */
  powerDay (asteroid: ColonyAsteroid, dayOfYear: number): void {
    const colony = asteroid.colony
    const owns = (name: string): boolean => this.corporationOf(asteroid).owns(name)
    const T = this.T
    let solar = colony.count(T.solarPanel) * 2 + colony.count(T.solarGenerator) * 4 + (colony.count(T.solarMatrix) + colony.count(T.protectedSolarMatrix)) * 8
    if (owns('POWER AMPLIFIER')) solar *= 2
    let plants = 0
    if (asteroid.deposits[1] !== 0) {
      if ((dayOfYear & 3) === 0) asteroid.deposits[1]--
      plants = colony.count(T.powerplant) * 32
    }
    let made = word(solar + plants + colony.count(T.cpu) * 8)
    if (colony.halvedPowerDays) {
      colony.halvedPowerDays--
      made = word(signedWord(made) >> 1)
    }
    colony.power.made = made
    let left = signedWord(made + colony.power.stored)
    const special: Record<number, number> = {
      [T.screenGenerator]: colony.count(T.screenGenerator) * 7,
      [T.nullifier]: asteroid.nullifier ? colony.count(T.nullifier) * 4 : 0,
      [T.engines]: colony.count(T.engines) * signedByte((asteroid.speed & 0xff) + 2)
    }
    colony.power.used = 0
    let failedAt = -1
    this.catalogue.powerOrder.forEach((type, place) => {
      let use
      if (type in special) use = special[type]
      else {
        const n = colony.count(type)
        if (!this.powerUse[type] || !n) return
        use = word(n * this.powerUse[type])
      }
      colony.power.used = word(colony.power.used + use)
      if (failedAt >= 0) return
      left = signedWord(left - use)
      if (left < 0) failedAt = place
    })
    if (failedAt < 0) {
      if (colony.shortfall) {
        colony.redrawScreens = true
        colony.shortfall = 0
      }
      let cap = colony.count(T.powerStore) * 200
      if (owns('HI-ENERGY POWER STORES')) cap *= 2
      cap += colony.count(T.cpu) * 50
      colony.power.stored = word(Math.min(left, cap))
    } else {
      colony.shortfall = 40 - failedAt
      colony.redrawScreens = true
      colony.power.stored = 0
    }
  }

  /** Eight people for each workplace, served in order: a group without them works only some days. */
  workers (colony: Colony): void {
    const T = this.T
    let bits = 0xff
    let spare = colony.population
    const groups: [number, number[]][] = [[1, [T.mine]], [2, [T.deepBore, T.seismic]], [3, [T.yard]], [4, [T.missileSilo]], [5, [T.commandCentre]]]
    for (const [bit, types] of groups) {
      const n = types.reduce((s, t) => s + colony.count(t), 0)
      spare = signedWord(spare - word(n << 3))
      if (spare < 0) bits &= ~(1 << bit)
    }
    colony.spareWorkers = spare
    if (colony.strikeDays) {
      bits = 0
      colony.strikeDays--
    }
    colony.workBits = bits & 0xff
  }

  security (asteroid: ColonyAsteroid): void {
    const colony = asteroid.colony
    let level
    const over = signedWord(colony.population - 50)
    if (over > 0 && Math.trunc(over / 100) > colony.count(this.T.security)) level = colony.crime + 1
    else level = Math.max(0, colony.crime - 1)
    level = Math.min(level, 310)
    colony.crime = level
    if (level < 40) {
      colony.incidentTimer = 0
      return
    }
    colony.incidentTimer = (colony.incidentTimer - 1) & 0xff
    if (signedByte(colony.incidentTimer) < 0) {
      colony.incidentTimer = this.random.next(30) + 30
      return
    }
    if (colony.incidentTimer !== 0) return
    const R = this.random
    if (level < 100) {
      if (R.next(2) !== 0) return this.strike(asteroid, R.next(20) + 10)
      return this.theft(asteroid, R.next(90) * 100 + 1000)
    }
    if (level < 200) {
      const roll = R.next(3)
      if (roll === 0) return this.theft(asteroid, word(R.next(400) * 100 + 10000))
      if (roll === 1) return this.strike(asteroid, R.next(70) + 30)
      return this.desertion(asteroid, R.next(10) + 5)
    }
    if (level < 300) {
      const roll = R.next(4)
      if (roll === 0) return this.theft(asteroid, R.next(500) * 100 + 50000)
      if (roll === 1) return this.desertion(asteroid, R.next(20) + 10)
      if (roll === 2) return this.missileTheft(asteroid)
      return this.shipTheft(asteroid, ['ASSAULT FIGHTER', 'SCOUTSHIP'])
    }
    const roll = R.next(5)
    if (roll === 0) return this.theft(asteroid, R.next(400) * 1000 + 100000)
    if (roll === 1) return this.desertion(asteroid, R.next(20) + 10)
    if (roll === 2) return this.shipTheft(asteroid, ['ASSAULT FIGHTER', 'COMBAT EAGLE', 'SCOUTSHIP', 'TRANSPORTER'])
    if (roll === 3) return this.missileTheft(asteroid)
    return this.blueprintTheft(asteroid)
  }

  strike (asteroid: ColonyAsteroid, days: number): void {
    asteroid.colony.strikeDays = days & 0xff
    this.tell({ text: 350, asteroid: asteroid.name, report: true }, this.corporationOf(asteroid))
  }

  desertion (asteroid: ColonyAsteroid, people: number): void {
    const colony = asteroid.colony
    if (colony.population < 50) return
    colony.population = word(colony.population - people)
    this.tell({ text: 351, asteroid: asteroid.name, report: true }, this.corporationOf(asteroid))
  }

  /** Money stolen: from the money first, then the funds in order; the report shows the last purse's part. */
  theft (asteroid: ColonyAsteroid, amount: number): void {
    const c = this.corporationOf(asteroid)
    const purses: FundName[] = ['CONSTRUCTION', 'VEHICLES', 'INTELLIGENCE', 'MISSILES']
    const everything = c.money + purses.reduce((s, p) => s + c.funds[p], 0)
    let shown = amount
    if (amount <= c.money) c.money -= amount
    else {
      let rest = amount - c.money
      c.money = 0
      let done = false
      for (const p of purses) {
        if (rest <= c.funds[p]) {
          c.funds[p] -= rest
          shown = rest
          done = true
          break
        }
        rest -= c.funds[p]
        c.funds[p] = 0
      }
      if (!done) shown = everything
    }
    this.tell({ text: 349, asteroid: asteroid.name, amount: shown, report: true }, this.corporationOf(asteroid))
  }

  missileTheft (asteroid: ColonyAsteroid): void {
    const colony = asteroid.colony
    let i = this.random.next(9)
    for (let k = 0; k < 3; k++, i++) {
      if (colony.missiles[i] !== 0) {
        colony.missiles[i] = 0
        colony.launchQueue.fill(0)
        this.tell({ text: 352, asteroid: asteroid.name, missile: this.catalogue.missiles[i].name, report: true }, this.corporationOf(asteroid))
        return
      }
    }
  }

  shipTheft (asteroid: ColonyAsteroid, names: string[]): void {
    const name = this.steal(asteroid, names)
    if (name) this.tell({ text: 353, asteroid: asteroid.name, ship: name, report: true }, this.corporationOf(asteroid))
  }

  blueprintTheft (asteroid: ColonyAsteroid): void {
    const owned = this.catalogue.blueprints.filter((b) => this.corporationOf(asteroid).owns(b.name))
    if (!owned.length) return
    const b = owned[this.random.next(owned.length)]
    this.corporationOf(asteroid).blueprints.delete(b.name)
    this.tell({ text: 419, asteroid: asteroid.name, blueprint: b.name, report: true }, this.corporationOf(asteroid))
  }

  /** The one corporation given for every colony (there must be one when no corporationOf is given). */
  static only (corporation: Corporation | null): Corporation {
    if (!corporation) throw new Error('a colony day needs a corporation or corporationOf')
    return corporation
  }
}
