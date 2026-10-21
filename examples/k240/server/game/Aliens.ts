// The alien race's side of the war, once a day: every colony of theirs builds by its plans, grows or dies, mines,
// builds missiles and ships, sends scouts and colony ships, watches for the corporations' satellites, missiles and
// fleets, and attacks with fleets and salvos of missiles (every corporation's asteroids their targets alike). What differs between races is their AlienRace's; this is the
// machinery they share (the census of ships, fleets, salvos, plans, the targets they know).

import { KllKpQua } from './races/KllKpQua.ts'
import { OreEaters } from './races/OreEaters.ts'
import { AxZilanth } from './races/AxZilanth.ts'
import { Tylaran } from './races/Tylaran.ts'
import { Rigellian } from './races/Rigellian.ts'
import { Swixaran } from './races/Swixaran.ts'
import { Colony } from './Colony.ts'
import { Belt } from './Belt.ts'
import { AlienRace } from './AlienRace.ts'
import type { AlienRaceData, ScenarioData } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'
import type { Building } from './Building.ts'
import type { Fleet } from './Fleet.ts'
import type { Random } from '../../common/Random.ts'
import type { Ship } from './Ship.ts'
import type { Space } from './Space.ts'
import type { World } from './World.ts'
import type { AlienSettled } from './types.ts'

const RACES = [KllKpQua, OreEaters, AxZilanth, Tylaran, Rigellian, Swixaran]

/** The options of {@link Aliens}. */
export interface AliensOptions {
  world: World
  race: AlienRaceData
  scenario: ScenarioData
}

/** Which free asteroid a colony ship makes for. */
export type FreePick = 'nearest' | 'last' | 'richest'

/** The fields of {@link Aliens} a save keeps (its tables and its race's behaviour come from the scenario). */
export type AliensSnapshot = Partial<Pick<Aliens, 'counter' | 'ticks' | 'alarmed' | 'quiet' | 'cloaked' | 'virusUsed' | 'colonyDied' | 'nearCounter' | 'timerA' | 'timerB' | 'revenge' | 'spotted'>>

export class Aliens {
  declare world: World
  declare data: AlienRaceData
  declare scenario: ScenarioData
  declare number: number
  declare behaviour: AlienRace
  declare counter: number
  declare ticks: number
  declare alarmed: boolean
  /** Days of quiet after a missile alarm and after a fleet alarm; the attack cooldown. */
  declare quiet: { missiles: number, fleets: number, attack: number }
  /** The Swixarans' main asteroid hides under its cloak while a cloak generator stands. */
  declare cloaked: boolean
  declare virusUsed: boolean
  declare colonyDied: boolean
  declare nearCounter: number
  declare timerA: number
  declare timerB: number
  /** The Ax-Zilanth's fleet sent once a colony of theirs has died. */
  declare revenge?: boolean
  /** The Swixarans' sensors shot down a spy satellite: a salvo follows. */
  declare spotted?: boolean

  /**
   * @param options
   * @param options.world
   * @param options.race The race's tables (aliens.json)
   * @param options.scenario The race's scenario (scenarios.json)
   */
  constructor ({ world, race, scenario }: AliensOptions) {
    this.world = world
    this.data = race
    this.scenario = scenario
    this.number = scenario.scenario
    this.behaviour = new RACES[this.number - 1]({ aliens: this, data: race })
    this.counter = 0
    this.ticks = 0
    this.alarmed = false
    /** Days of quiet after a missile alarm and after a fleet alarm; the attack cooldown. */
    this.quiet = { missiles: 0, fleets: 0, attack: 0 }
    /** The Swixarans' main asteroid hides under its cloak while a cloak generator stands. */
    this.cloaked = (race.parameters.startFlags & 4) !== 0
    this.virusUsed = false
    this.colonyDied = false
    this.nearCounter = 0
    this.timerA = race.parameters.timerA
    this.timerB = race.parameters.timerB
  }

  get random (): Random {
    return this.world.random
  }

  get space (): Space {
    // The aliens are made with the mission's space
    return this.world.space!
  }

  get colonies (): AlienSettled[] {
    // Every alien colony has its timers from the start or its founding (timers)
    return this.world.alienColonies as AlienSettled[]
  }

  /** The start: the scenario's first event; each colony's timers. */
  started (scenario: ScenarioData): void {
    const s = scenario.alienStart
    if (s.firstEvent && this.world.events) this.world.events.firstEvent(s.firstEvent, s.firstEventDays)
    for (const a of this.colonies) this.timers(a)
  }

  timers (asteroid: ColonyAsteroid): void {
    const p = this.data.parameters
    Object.assign(asteroid.colony, { fleetTimer: p.fleetTimerStart, colonyTimer: p.colonyShipTimerStart, missileTimer: p.missileTimerStart, slotsBuilding: [], nextPlan: 0, sleep: asteroid.colony.sleep || 0 })
  }

  /** The corporations' asteroids the aliens know. */
  get targets (): ColonyAsteroid[] {
    // A player's asteroid is one with a colony
    return this.world.belt.asteroids.filter((a): a is ColonyAsteroid => a.owner === 'player' && !!a.knownToAliens)
  }

  /** A known target at random, or null. */
  someTarget (): ColonyAsteroid | null {
    const t = this.targets
    return t.length ? t[this.random.next(t.length)] : null
  }

  /** The least populated known target. */
  weakestTarget (): ColonyAsteroid | null {
    const t = this.targets
    if (!t.length) return null
    return t.reduce((a, b) => (b.colony.population < a.colony.population ? b : a))
  }

  /** A player's asteroid found: the alarm sounds on the next day. */
  found (asteroid: Asteroid): void {
    if (asteroid.knownToAliens) return
    asteroid.knownToAliens = true
    this.alarmed = true
  }

  /** The day (at the half day). */
  day (): void {
    this.ticks++
    this.counter++
    if (this.counter >= this.data.parameters.decisionEveryDays) this.counter = 0
    if (this.alarmed) {
      this.alarmed = false
      this.behaviour.alarm()
      this.counter = 0
    }
    // The attack cooldown runs down by the day; the alarms' quiet by each look (missileAlarm, fleetAlarm)
    if (this.quiet.attack > 0) this.quiet.attack--
    for (const a of this.colonies) {
      if (a.stasis || a.owner !== 'alien') continue
      this.colonyDay(a)
    }
    if (this.cloaked && !this.colonies.some((a) => a.cloakGenerator)) {
      this.cloaked = false
      this.world.tellAll({ text: 540 })
    }
  }

  colonyDay (a: AlienSettled): void {
    const colony = a.colony
    if (colony.surfaceHits >= this.world.catalogue.military.combat.surfaceHitsBeforeBlast.aliens) colony.surfaceHits = 0
    const edge = a.x < 4 || a.x >= 316 || a.y < 4 || a.y >= 196
    if (edge && !a.nullifier && !a.held) {
      this.behaviour.edge(a)
      return
    }
    if (this.ticks % 11 === 0) this.spot(a)
    for (const b of colony.buildings.slice()) {
      if (!b.built) {
        b.days--
        if (b.days <= 0) b.days = 0
        continue
      }
      if (b.type === 94) this.space.missiles.siloDay(a, 'alien')
      if ([107, 97, 98].includes(b.type)) this.turret(a, b)
    }
    if (colony.sleep > 0) {
      colony.sleep--
      return
    }
    // On a decision day: the plan the colony wants (it stays wanted until a plan is built), or one drawn
    if (this.counter === 0) this.plan(a, colony.nextPlan || this.random.next(8))
    if (this.behaviour.grow(a) === 'die') return this.die(a)
    if (a.owner !== 'alien') return
    this.behaviour.attack(a)
    this.satellites(a)
    this.scout(a)
    this.behaviour.colonyShip(a)
    if (a.movingBase) return
    this.behaviour.mine(a)
    this.missiles(a)
    this.ships(a)
  }

  /** Player asteroids within 40 of an alien colony become known to the aliens. */
  spot (a: AlienSettled): void {
    for (const p of this.world.belt.asteroids) {
      if (p.owner === 'player' && Math.abs(p.x - a.x) <= 40 && Math.abs(p.y - a.y) <= 40) this.found(p)
    }
  }

  /** A building plan: its four kinds each put up if under their most (or past it by chance). */
  plan (asteroid: AlienSettled, number: number): void {
    asteroid.colony.nextPlan = 0
    const types = this.data.buildPlans[number] || []
    const chance = this.data.parameters.overBuildChancePercent
    for (const type of types) {
      const kind = this.world.catalogue.building(type)
      if (!kind) continue
      // The completed ones only (a building still going up is not counted yet)
      const have = asteroid.colony.count(type)
      if (kind.most !== undefined && have >= kind.most && (kind.onlyMost || this.random.next(100) >= chance)) continue
      const cells = asteroid.surface.findPlace(this.random, kind.cells)
      if (!cells || asteroid.colony.buildings.length >= 100) continue
      this.world.putUp(asteroid, kind, cells, kind.buildTime)
    }
  }

  /**
   * An alien turret's day: with power (the power converters or a power store), its countdown runs; at nought it
   * picks a player ship over the colony as the guns pick (the generator's state read and moved on, whether there is
   * one or not) and hits it, and starts again from the race's reload days (a day later when the colony is in view and
   * the shot shown).
   */
  turret (a: AlienSettled, b: Building): void {
    if (!this.has(a, 103, 81)) return
    b.countdown = ((b.countdown - 1) << 24) >> 24
    if (b.countdown > 0) return
    if (b.countdown === 0) {
      const p = this.data.parameters
      const damage = b.type === 107 ? p.laserDamage : b.type === 97 ? p.plasmaDamage : p.photonDamage
      const target = this.space.combat.pick(this.space.at(a).filter((s) => s.owner === 'player'))
      if (target) {
        this.space.combat.hit(target, damage, true)
        if (this.space.watched.has(a.slot)) return
      }
    }
    b.countdown = this.data.parameters.turretReloadDays
  }

  /** A colony with no one left: lost, its buildings with it; the player paid. */
  die (asteroid: AlienSettled): void {
    this.colonyDied = true
    this.world.emptied(asteroid)
  }

  /** A building lost: a colony that loses its vital buildings dies at its next day (its race's growth says). */
  buildingLost (asteroid: Asteroid, building: Building): void {}

  /** The player's spy satellites over a colony: the colony's sensors may shoot one down (every 16 days). */
  satellites (a: AlienSettled): void {
    if (!this.world.clock.every(16)) return
    const colony = a.colony
    if (!colony.spySatellites) return
    colony.attention = (colony.attention || 0) + 1
    const sensors = this.behaviour.sensors ? this.behaviour.sensors(a) : this.count(a, 96)
    for (let i = 0; i <= sensors; i++) {
      if (this.random.next(100) < colony.attention) {
        colony.spySatellites--
        colony.attention = 5
        if (this.number === 6) this.spotted = true
        break
      }
    }
  }

  count (a: AlienSettled, type: number): number {
    return a.colony.count(type)
  }

  /**
   * The fleet timer: the colony's scout (the first over it, whatever it was doing) off exploring a sector drawn at
   * random, 0-39 (0 is no sector: the original reads the place before its table), then home to land.
   */
  scout (a: AlienSettled): void {
    const colony = a.colony
    colony.fleetTimer--
    if (colony.fleetTimer > 0) return
    colony.fleetTimer = this.data.parameters.fleetTimerStart
    const scout = this.space.at(a).find((s) => s.owner === 'alien' && s.code === 0x3f)
    if (!scout) return
    this.space.orders.give(scout, { then: 'scout', sector: this.random.next(40) })
    scout.alienScout = true
  }

  /** The missile timer: one missile of a kind picked by the race's weights. */
  missiles (a: AlienSettled): void {
    if (this.number === 4) return
    const colony = a.colony
    colony.missileTimer--
    if (colony.missileTimer > 0) return
    colony.missileTimer = this.data.parameters.missileTimerStart
    if (!this.has(a, 103) || !this.has(a, 87) || !this.has(a, 94)) return
    let roll = this.random.next(100)
    const missiles = this.world.catalogue.missiles
    for (const m of missiles) {
      const w = this.data.missileWeightsPercent[m.name] ?? this.data.missileWeightsPercent[m.name.replace('.', '')]
      if (w === undefined || w < 0) continue
      roll -= w
      if (roll < 0) {
        if (colony.missiles[m.index] < 5) colony.missiles[m.index]++
        return
      }
    }
  }

  has (a: AlienSettled, ...types: number[]): boolean {
    return types.some((t) => a.colony.count(t) > 0)
  }

  /** The ship slots: each a day nearer; an empty one picks a ship by the race's weights. */
  ships (a: AlienSettled): void {
    if (!this.behaviour.shipyard(a)) return
    const colony = a.colony
    const n = this.behaviour.slots(a)
    while (colony.slotsBuilding.length < n) colony.slotsBuilding.push(null)
    colony.slotsBuilding.length = Math.max(n, colony.slotsBuilding.length)
    colony.slotsBuilding.forEach((slot, i) => {
      if (i >= n && !(slot && slot.extra)) return
      if (!slot) {
        let roll = this.random.next(100)
        for (const k of Object.values(this.data.ships)) {
          roll -= k.buildWeightPercent ?? 0
          if (roll < 0) {
            colony.slotsBuilding[i] = { code: k.code, days: k.buildDays ?? 0 }
            return
          }
        }
        return
      }
      slot.days--
      if (slot.days > 0) return
      colony.slotsBuilding[i] = null
      this.newShip(a, slot.code)
    })
  }

  /** A slot set to build a ship (a colony ship wanted). */
  order (a: AlienSettled, code: number, days: number, slot = 0): void {
    const colony = a.colony
    while (colony.slotsBuilding.length <= slot) colony.slotsBuilding.push(null)
    colony.slotsBuilding[slot] = { code, days }
  }

  newShip (a: AlienSettled, code: number): Ship | null {
    if (this.number === 3 && code >= 0x41 && !a.specialShip) code = 0x4b
    return this.space.alienShip(a, code)
  }

  /** The colony's ships not in a fleet nor on errands. */
  census (a: Asteroid): Ship[] {
    return this.space.at(a).filter((s) => s.owner === 'alien' && !s.fleet && !s.orders && s.code >= 0x3c && s.code <= 0x43)
  }

  /**
   * A fleet from a colony's ships: needs `min` fighting ships (not the colony ships); one battleship first if there
   * is one, then 1 to min(a, b) more. Answers it, or null.
   */
  fleet (a: Asteroid, min: number, first: number, second: number, retreat = 70, takeLarge = false): Fleet | null {
    const ships = this.census(a)
    const fighting = ships.filter((s) => s.code !== 0x41 && (takeLarge || s.code !== 0x42))
    if (fighting.length < min) return null
    const fleet = this.space.fleets.free('alien')
    if (!fleet) return null
    const picked = []
    const battleship = fighting.find((s) => s.code === 0x43)
    if (battleship) picked.push(battleship)
    let more = this.random.next(Math.min(first, second)) + 1
    for (const s of fighting) {
      if (more <= 0) break
      if (picked.includes(s)) continue
      picked.push(s)
      more--
    }
    for (const s of picked) this.space.fleets.join(s, fleet.id)
    fleet.retreat = retreat
    fleet.at = a.slot
    return fleet
  }

  /** A fleet sent against a player's asteroid. */
  attackWith (fleet: Fleet | null, target: Asteroid | null, from: Asteroid): void {
    if (!fleet || !target) return
    this.space.fleets.depart(fleet)
    fleet.home = from.slot
    fleet.destination = target.slot
    fleet.state = 'attack'
    fleet.steel()
    this.alert(from, 'fleet')
  }

  /** A fleet sent for the player's nearest fleet in space. */
  interceptWith (fleet: Fleet | null, enemy: Fleet | null, from: Asteroid): void {
    if (!fleet || !enemy) return
    this.space.fleets.depart(fleet)
    fleet.home = from.slot
    fleet.enemy = enemy.id
    fleet.state = 'intercept'
    this.alert(from, 'fleet')
  }

  /** The player's fleet in space within the colony's fleet alarm range, or null. */
  fleetAlarm (a: Asteroid): Fleet | null {
    const range = this.data.parameters.fleetAlarmRange
    if (this.quiet.fleets > 0) {
      this.quiet.fleets--
      return null
    }
    const f = this.space.fleets.of('player').find((f) => f.size && f.at === null && Math.abs(f.x - a.x) < range && Math.abs(f.y - a.y) < range)
    if (f) this.quiet.fleets = 16
    return f || null
  }

  /** A player's missile in flight within the colony's missile alarm range. */
  missileAlarm (a: Asteroid): boolean {
    const range = this.data.parameters.missileAlarmRange
    if (this.quiet.missiles > 0) {
      this.quiet.missiles--
      return false
    }
    const near = this.space.missiles.flying.some((m) => m.owner === 'player' && Math.abs(m.x - a.x) < range && Math.abs(m.y - a.y) < range)
    if (near) this.quiet.missiles = this.number === 3 ? 8 : 12
    return near
  }

  /** Missiles of the colony's store queued at a target. */
  queue (a: AlienSettled, target: Asteroid | null | undefined, picks: [number, number][]): void {
    if (!target) return
    const colony = a.colony
    let any = false
    for (const [i, n] of picks) {
      const take = Math.min(n, colony.missiles[i])
      if (take <= 0) continue
      colony.missiles[i] -= take
      colony.launchQueue[i] += take
      any = true
    }
    if (!any) return
    colony.missileTarget = target.slot
    this.alert(a, 'missiles')
  }

  /** Missiles of a kind moved from the store to the launch queue. */
  ready (a: AlienSettled, i: number, n = 1): void {
    a.colony.missiles[i] -= n
    a.colony.launchQueue[i] += n
  }

  /**
   * Whatever is queued to launch is aimed: at a known target drawn at random (then at `target` instead, when the
   * caller names one), and the player perhaps told.
   */
  aim (a: AlienSettled, target: Asteroid | null): void {
    const colony = a.colony
    if (!colony.launchQueue.some((n) => n > 0)) return
    const t = this.targets
    const drawn = t[this.random.next(t.length)]
    colony.missileTarget = (target || drawn).slot
    this.alert(a, 'missiles')
  }

  /** A quarter of the store (at most 10), each of a kind drawn until one in store comes up. */
  salvoQuarter (a: AlienSettled, target: Asteroid | null = null): void {
    if (!this.targets.length) return
    const store = a.colony.missiles
    let n = Math.min(10, store.reduce((x, y) => x + y, 0) >> 2)
    while (n > 0) {
      const i = this.random.next(11)
      if (!store[i]) continue
      this.ready(a, i)
      n--
    }
    this.aim(a, target)
  }

  /** `base` plus up to `extra` missiles, each of a kind drawn (99 draws at most), never the mega warhead. */
  salvoSome (a: AlienSettled, target: Asteroid | null, base: number, extra: number): void {
    if (!this.targets.length) return
    let n = base + this.random.next(extra)
    const store = a.colony.missiles
    const mega = this.world.catalogue.missiles.findIndex((m) => m.name === 'MEGA')
    for (let tries = 99; tries > 0 && n > 0; tries--) {
      const i = this.random.next(11)
      if (i === mega || !store[i]) continue
      this.ready(a, i)
      n--
    }
    this.aim(a, target)
  }

  /**
   * A salvo by one of the race's tables (with a missile bay): each kind by its count (one, or drawn up to it) if its
   * chance comes up, at most what is in store.
   */
  salvoTable (a: AlienSettled, target: Asteroid | null, name: string): void {
    const table = this.world.data.aliens.salvos[name]
    if (!table || !this.targets.length || !a.colony.count(94)) return
    const store = a.colony.missiles
    for (const [missile, { count, chancePercent }] of Object.entries(table)) {
      const i = this.world.catalogue.missiles.findIndex((m) => m.name.replace('.', '') === missile)
      if (i < 0 || !count) continue
      const n = count === 1 ? 1 : this.random.next(count) + 1
      if (chancePercent && this.random.next(100) > chancePercent) continue
      const take = Math.min(n, store[i])
      if (take > 0) this.ready(a, i, take)
    }
    this.aim(a, target)
  }

  /** The corporations told of a launch (missiles or a fleet) when their spy satellites watch the colony, 80 in 100. */
  alert (a: Asteroid, what: 'missiles' | 'fleet'): void {
    const colony = a.colony
    if (!colony || !colony.spySatellites) return
    if (this.random.next(100) >= 80) return
    colony.attention = (colony.attention || 0) + 1
    for (const seat of a.spiedBy) this.world.tell(seat, { text: what === 'missiles' ? 498 : 496, asteroid: a.name, speech: what === 'missiles' ? 19 : 20, quiet: true })
  }

  /**
   * Another asteroid coming close (every 10th look): a mega warhead from the store at it if it is not the aliens' and
   * the colony has silos, else the colony's ships flee. Answers whether one was found (the race then does no more).
   */
  nearCheck (a: AlienSettled): boolean {
    this.nearCounter++
    if (this.nearCounter % 10) return false
    const other = this.world.belt.asteroids.find((b) => b !== a && Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 16)
    if (!other) return false
    const mega = this.world.catalogue.missiles.findIndex((m) => m.name === 'MEGA')
    if (other.owner !== 'alien' && this.has(a, 94) && a.colony.missiles[mega] > 0) {
      this.ready(a, mega)
      a.colony.missileTarget = other.slot
    } else this.behaviour.regroup(a)
    return true
  }

  /**
   * An asteroid free for a colony: the nearest (by the belt's distance, anywhere), the last (highest slot, not at the
   * edge) or the richest (not at the edge); or null.
   */
  freeAsteroid (from: Asteroid, pick: FreePick = 'nearest'): Asteroid | null {
    const belt = this.world.belt
    if (pick === 'nearest') {
      // The nearest by the belt's own distance, wherever it lies (a later one wins a tie)
      let best: Asteroid | null = null
      let most = 256
      for (const b of belt.asteroids) {
        if (b === from || b.owner !== 'none' || b.colony) continue
        const d = Math.min(256, Belt.distance(from.x, from.y, b.x, b.y))
        if (d <= most && d < 256) {
          most = d
          best = b
        }
      }
      return best
    }
    const free = belt.asteroids.filter((b) => b.owner === 'none' && !b.colony && b.x >= 4 && b.x < 316 && b.y >= 4 && b.y < 196)
    if (!free.length) return null
    switch (pick) {
      case 'last': return free.reduce((x, y) => (y.slot > x.slot ? y : x))
      default: return free.reduce((x, y) => (y.deposits.reduce((s, d) => s + d, 0) > x.deposits.reduce((s, d) => s + d, 0) ? y : x))
    }
  }

  /** A colony ship off to found a colony with colonists; answers whether one went. */
  sendColonists (a: Asteroid, target: Asteroid | null, code: number, colonists: number): boolean {
    if (!target) return false
    const ship = this.census(a).find((s) => s.code === code)
    if (!ship) return false
    ship.colonists = colonists
    ship.mission = 'colony'
    this.space.orders.give(ship, { goTo: target.slot, then: 'settle' })
    return true
  }

  /** An alien ship arrived to found a colony: the asteroid becomes the aliens'. */
  arrived (ship: Ship): void {
    const a = this.world.asteroid(ship.at)
    if (!a) return
    if (a.owner === 'player' || (a.colony && a.colony.buildings.length)) {
      this.found(a)
      return
    }
    this.colonise(a, ship.colonists || 50)
    // The colony ship stays over its new colony, empty (it may carry colonists on from there)
    ship.colonists = 0
    ship.mission = null
  }

  /** An asteroid made a colony of the aliens'. */
  colonise (a: Asteroid, population: number): void {
    a.owner = 'alien'
    a.colony = new Colony({ owner: 'alien', catalogue: this.world.catalogue })
    a.colony.population = population
    a.colony.sleep = 40
    a.virusCells = []
    a.virus = false
    this.timers(AlienRace.settled(a))
    this.plan(AlienRace.settled(a), 1)
  }

  /** Whether a player's missile at a colony is turned aside (the Tylarans' warp manipulator). */
  repels (asteroid: Asteroid): boolean {
    return this.behaviour.repels(asteroid)
  }

  pods (asteroid: Asteroid): number {
    return this.behaviour.pods(asteroid)
  }

  ownWarhead (target: Asteroid, warhead: string): boolean {
    return this.behaviour.ownWarhead(target, warhead)
  }

  /** The regrouping and the teleport, the race's. */
  edge (a: AlienSettled): void {
    this.behaviour.edge(a)
  }

  save (): AliensSnapshot {
    const out: Partial<Aliens> = Object.assign({}, this)
    for (const key of ['world', 'data', 'scenario', 'number', 'behaviour'] as const) delete out[key]
    return out
  }

  load (saved: AliensSnapshot): void {
    Object.assign(this, saved)
  }
}
