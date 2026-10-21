// The day of each of a colony's buildings, after every colony's own day, in the order they were put up: a building
// going up comes a day nearer (and on completion does what it does: the C.P.U. founds the colony), mines dig, the
// C.P.U.'s reserves fall, nullifiers and engines stop without power, repair facilities mend, construction yards work
// on their ships, turrets count down to a shot. Then, at the half day, the weapons factory's missiles and
// satellites; and last in the colony's day, the space dock's ship.

const word = (v) => v & 0xffff

export class BuildingsDay {
  /**
   * @param {object} options
   * @param {Catalogue} options.catalogue
   * @param {Random} options.random
   * @param {function} options.corporationOf Whose a colony is: (asteroid) answers its Corporation
   * @param {function} options.tell A message for a corporation: (message, corporation)
   * @param {object} options.world What happens beyond the colony: { shipBuilt(asteroid, ship, weapons),
   *   turretShot(asteroid, building, damage), launch(asteroid), founded(asteroid) }
   */
  constructor ({ catalogue, random, corporationOf, tell, world }) {
    this.catalogue = catalogue
    this.random = random
    this.corporationOf = corporationOf
    this.tell = tell
    this.world = world
    const t = (name) => catalogue.type(name)
    this.T = {
      storage: t('STORAGE FACILITY'),
      weaponsFactory: t('WEAPONS FACTORY'),
      mine: t('MINE'),
      nullifier: t('GRAVITY NULLIFIER'),
      deepBore: t('DEEP BORE MINE'),
      repair: t('REPAIR FACILITY'),
      cpu: t('C.P.U.'),
      seismic: t('SEISMIC PENETRATOR'),
      engines: t('ASTEROID ENGINES'),
      commandCentre: t('COMMAND CENTRE'),
      yard: t('CONSTRUCTION YARD'),
      screenGenerator: t('SCREEN GENERATOR'),
      security: t('SECURITY CENTRE'),
      laser: t('LASER TURRET'),
      plasma: t('PLASMA TURRET'),
      photon: t('PHOTON TURRET'),
      pod: t('ANTI-MISSILE POD'),
      silo: t('MISSILE SILO'),
      landingPad: t('LANDING PAD')
    }
    const turrets = catalogue.military.turrets
    this.turretDamage = {
      [this.T.laser]: turrets['LASER TURRET'].damage,
      [this.T.plasma]: turrets['PLASMA TURRET'].damage,
      [this.T.photon]: turrets['PHOTON TURRET'].damage
    }
    for (const name of turrets.alsoLaser) this.turretDamage[t(name)] = turrets['LASER TURRET'].damage
  }

  /** Whether a group of workplaces is short of people and this is one of its idle days. */
  idle (colony, bit) {
    return !(colony.workBits & (1 << bit)) && this.random.next(10) >= 4
  }

  /** Every building of a colony, in order. */
  day (asteroid, dayOfYear) {
    const colony = asteroid.colony
    const T = this.T
    for (const b of colony.buildings.slice()) {
      if (!b.built) {
        this.construct(asteroid, b)
        continue
      }
      switch (b.type) {
        case T.mine: this.mine(asteroid, dayOfYear); break
        case T.deepBore: this.deepBore(asteroid, dayOfYear); break
        case T.seismic: this.seismic(asteroid, dayOfYear); break
        case T.nullifier:
          if (colony.shortfall >= 3) asteroid.nullifier = false
          break
        case T.engines:
          if (colony.shortfall >= 1) asteroid.speed = -1
          break
        case T.cpu:
          if (colony.cpu.air) colony.cpu.air--
          if (colony.cpu.food) colony.cpu.food--
          if (colony.cpu.water) colony.cpu.water--
          break
        case T.repair: this.repair(asteroid, dayOfYear); break
        case T.yard: this.yard(asteroid, b); break
        case T.silo: this.world.launch(asteroid, b); break
        default:
          if (b.type in this.turretDamage) this.turret(asteroid, b)
      }
    }
  }

  /** A day off a building going up; done at nought, when some kinds act. */
  construct (asteroid, b) {
    const colony = asteroid.colony
    b.days--
    if (b.days > 0) return
    b.days = 0
    const T = this.T
    switch (b.type) {
      case T.cpu:
        colony.population = 50
        colony.founding = 0
        Object.assign(colony.cpu, this.catalogue.rules.colony.cpuStart)
        this.world.founded(asteroid)
        break
      case T.security:
        colony.incidentTimer = 0
        colony.crime = Math.max(0, colony.crime - 100)
        break
      case T.screenGenerator:
        colony.redrawScreens = true
        break
      case T.nullifier:
        asteroid.nullifier = true
        break
    }
  }

  /** Ore put in store as far as the storage holds it: what did not fit. */
  store (colony, ore, amount) {
    const room = colony.storage
    const total = colony.stored + amount
    if (room >= total) {
      colony.stores[ore] += amount
      return 0
    }
    const over = total - room
    colony.stores[ore] += amount - over
    return over
  }

  mine (asteroid, day) {
    if (this.corporationOf(asteroid).owns('2ND GENERATION MINES')) {
      if (day & 1) return
    } else if (day & 3) return
    if (asteroid.colony.shortfall >= 9 || this.idle(asteroid.colony, 1)) return
    this.dig(asteroid, 0)
  }

  deepBore (asteroid, day) {
    if (this.corporationOf(asteroid).owns('2ND GEN DEEP BORE MINES')) {
      if (day & 7) return
    } else if (day & 15) return
    if (asteroid.colony.shortfall >= 8 || this.idle(asteroid.colony, 2)) return
    this.dig(asteroid, 4)
  }

  /** One unit of one of four ores, starting at one chosen at random and taking the next with a deposit left. */
  dig (asteroid, first) {
    let i = this.random.next(4)
    for (let tries = 0; tries < 4; tries++) {
      if (asteroid.deposits[first + i] !== 0) {
        asteroid.deposits[first + i]--
        if (this.store(asteroid.colony, first + i, 1)) asteroid.deposits[first + i]++
        return
      }
      i = (i + 1) & 3
    }
  }

  seismic (asteroid, day) {
    if (day & 15) return
    if (asteroid.colony.shortfall >= 6 || this.idle(asteroid.colony, 2)) return
    const ore = 8 + this.random.next(2)
    if (asteroid.deposits[ore] === 0) return
    asteroid.deposits[ore]--
    if (this.store(asteroid.colony, ore, 1)) asteroid.deposits[ore]++
  }

  repair (asteroid, day) {
    const colony = asteroid.colony
    if (colony.shortfall >= 19 || (day & 7)) return
    const bonus = this.corporationOf(asteroid).owns('BUILDING ARMOUR') ? 10 : 0
    for (const b of colony.buildings) {
      const kind = this.catalogue.building(b.type)
      if (kind && b.armour !== kind.armour + bonus) b.armour = Math.min(b.armour + 1, kind.armour + bonus)
    }
    for (const [name, ships] of Object.entries(colony.hangar)) {
      const full = this.catalogue.ship(name).armour
      for (const s of ships) if (s.armour && s.armour < full) s.armour++
    }
  }

  /**
   * A construction yard's day on its job ({ ship, weapons, count, days }): a part of the cost from the vehicles fund,
   * the ores taken on the last days, a ship to the hangar at nought.
   */
  yard (asteroid, b) {
    const colony = asteroid.colony
    if (colony.shortfall >= 11 || !colony.count(this.T.weaponsFactory)) return
    if (this.idle(colony, 3)) return
    const job = b.job
    if (!job || job.count <= 0) return
    const ship = this.catalogue.ship(job.ship)
    const perDay = Math.trunc(this.jobCost(job) / ship.buildDays)
    if (perDay >= this.corporationOf(asteroid).funds.VEHICLES) return
    const oreA = this.catalogue.ore(ship.oreA)
    const oreB = this.catalogue.ore(ship.oreB)
    let takeA = false
    if (job.days <= ship.oreAAmount) {
      if (colony.stores[oreA] === 0) return
      takeA = true
    }
    if (job.days <= ship.oreBAmount) {
      if (colony.stores[oreB] === 0) return
      if (takeA) colony.stores[oreA]--
      colony.stores[oreB]--
    }
    this.corporationOf(asteroid).funds.VEHICLES = Math.max(0, this.corporationOf(asteroid).funds.VEHICLES - perDay)
    job.days--
    if (job.days !== 0) return
    this.world.shipBuilt(asteroid, job.ship, job.weapons)
    job.days = ship.buildDays
    job.count--
    if (job.count <= 0) b.job = null
  }

  /** A ship's cost with its weapons (the space dock's cost word means 200000). */
  jobCost (job) {
    const ship = this.catalogue.ship(job.ship)
    let cost = ship.cost === 0xffff ? 200000 : ship.cost
    for (const w of job.weapons) if (w) cost += this.catalogue.weapons.find((x) => x.name === w).cost
    return cost
  }

  /** A turret's countdown to its next shot at an enemy ship over the asteroid. */
  turret (asteroid, b) {
    if (asteroid.colony.shortfall >= this.catalogue.military.turrets.stopAtShortfall) return
    if (b.countdown > 0) {
      b.countdown--
      return
    }
    b.countdown = this.catalogue.military.turrets.reloadDays
    let damage = this.turretDamage[b.type]
    if (this.corporationOf(asteroid).owns('TURRET OPTIMISER')) damage *= this.catalogue.military.turrets.optimiserMultiplies
    this.world.turretShot(asteroid, b, damage)
  }

  /** At the half day, every 8th: the weapons factory's missiles, one of each kind ordered. */
  missiles (asteroid, day) {
    const colony = asteroid.colony
    if (day & 7) return
    if (!colony.count(this.T.weaponsFactory)) return
    if (!(colony.workBits & 16) && this.random.next(10) >= 4) return
    const limit = this.corporationOf(asteroid).owns('MISSILE BAY EXTENSION') ? 20 : 10
    this.catalogue.missiles.forEach((m, i) => {
      if (!colony.missileOrders[i] || colony.missiles[i] === limit) return
      const ore = this.catalogue.ore(m.ore)
      if (m.cost > this.corporationOf(asteroid).funds.MISSILES || m.oreAmount > colony.stores[ore]) return
      colony.stores[ore] -= m.oreAmount
      this.corporationOf(asteroid).funds.MISSILES -= m.cost
      colony.missileOrders[i]--
      colony.missiles[i]++
    })
  }

  /** At the half day, every 16th: one spy satellite ordered, for its cost and two barium. */
  satellites (asteroid, day) {
    const colony = asteroid.colony
    if (day & 15) return
    if (!colony.count(this.T.weaponsFactory) || !colony.satellitesOrdered) return
    const s = this.catalogue.rules.satellites
    const ore = this.catalogue.ore(s.ore)
    if (this.corporationOf(asteroid).funds.INTELLIGENCE < s.cost) return
    if (colony.stores[ore] < s.oreAmount) {
      this.tell({ text: 477, asteroid: asteroid.name }, this.corporationOf(asteroid))
      return
    }
    colony.stores[ore] -= s.oreAmount
    this.corporationOf(asteroid).funds.INTELLIGENCE -= s.cost
    colony.satellitesOrdered--
    colony.satellites++
  }

  /** The space dock's ship ({ ship, weapons, count, days, oreA, oreB: left to take }), last in the colony's day. */
  dock (asteroid) {
    const colony = asteroid.colony
    const job = colony.dockJob
    if (!colony.count(this.T.weaponsFactory) || !job || job.count <= 0) return
    const ship = this.catalogue.ship(job.ship)
    const perDay = Math.trunc(this.jobCost(job) / ship.buildDays)
    if (perDay >= this.corporationOf(asteroid).funds.VEHICLES) return
    const oreA = this.catalogue.ore(ship.oreA)
    const oreB = this.catalogue.ore(ship.oreB)
    if (job.oreA && colony.stores[oreA] === 0) return
    if (job.oreB) {
      if (colony.stores[oreB] === 0) return
      if (job.oreA) {
        job.oreA--
        colony.stores[oreA]--
      }
      colony.stores[oreB]--
      job.oreB--
    }
    this.corporationOf(asteroid).funds.VEHICLES = Math.max(0, this.corporationOf(asteroid).funds.VEHICLES - perDay)
    job.days--
    if (job.days !== 0) return
    this.world.shipBuilt(asteroid, job.ship, job.weapons)
    job.count--
    if (job.count > 0) Object.assign(job, { days: ship.buildDays, oreA: ship.oreAAmount, oreB: ship.oreBAmount })
    else colony.dockJob = null
  }

  static word (v) {
    return word(v)
  }
}
