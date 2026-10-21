// A game of K240 under way: the belt and its asteroids, the corporations (a seat each) and their colonies, the alien
// race, the ships, fleets and missiles, the market and the random events, all run frame by frame on the original's
// clock. A frame moves the clock; every fourth frame is a pass of the game's loop (an asteroid of the belt moves, the
// things in space and on the surfaces act); the quarter days, half days and days bring what they bring, in the
// original's order.
//
// The world's time stops while the player has a message to read or a window open (the original's rule for one
// player; with several seats nothing holds it).

import { Clock } from './Clock.ts'
import { Belt } from './Belt.ts'
import { Colony } from './Colony.ts'
import { Building } from './Building.ts'
import { ColonyDay } from './ColonyDay.ts'
import { BuildingsDay } from './BuildingsDay.ts'
import { Market } from './Market.ts'
import { Sensors } from './Sensors.ts'
import { Intelligence } from './Intelligence.ts'
import { Asteroid } from './Asteroid.ts'
import { Corporation } from './Corporation.ts'
import { Corporations } from './Corporations.ts'
import { Explosions } from './Explosions.ts'
import type { Catalogue } from '../../common/Catalogue.ts'
import type { Random } from '../../common/Random.ts'
import type { Cell, GameTables, Happening, MessageFields, ReportAnswer } from '../../common/types.ts'
import type { Aliens, AliensSnapshot } from './Aliens.ts'
import type { ClockSave } from './Clock.ts'
import type { CorporationSave, Ending, Result } from './Corporation.ts'
import type { MarketSave, Transporter } from './Market.ts'
import type { RandomEvents, RandomEventsSave } from './RandomEvents.ts'
import type { Space, SpaceSave } from './Space.ts'
import type { ColonyAsteroid } from './Asteroid.ts'

/** How the belt's game is over: won, lost, or (a check's replay) its passes run out. */
export type WorldOver = Result | 'replayed'

/** The world's countdowns, in days (discovery in quarter days); a save from before the seats has the gravity field's. */
export interface Countdowns {
  meteors: number
  discovery: number
  sixth: number
  collision: number
  startNullifier?: number
}

/** What putting a building up needs of its kind: the type, the armour, the build time (the player's or the aliens'). */
export interface BuildingPlan {
  type: number
  armour: number
  buildDays?: number
  buildTime?: number
}

/** The options of a {@link World}. */
export interface WorldOptions {
  data: GameTables
  catalogue: Catalogue
  random: Random
  corporations?: Corporations | null
}

/** The world's own fields kept in a save. */
export type WorldOwn = Pick<World, (typeof World)['SAVED'][number]>

/** What every saved world has. */
interface WorldSaveParts {
  own: WorldOwn
  random: number[]
  clock: ClockSave
  belt: ReturnType<Belt['save']>
  space: SpaceSave | null
  aliens: AliensSnapshot | null
  events: RandomEventsSave | null
}

/**
 * The whole world as plain data: its corporations by seat, or (a save from before the seats) its one corporation,
 * whose transporter the market kept.
 */
export type WorldSave = WorldSaveParts & (
  | { corporations: CorporationSave[], market: MarketSave }
  | { corporations?: undefined, corporation: CorporationSave, market: MarketSave & { transporter: Transporter } }
)

export class World {
  declare data: GameTables
  declare catalogue: Catalogue
  declare random: Random
  declare clock: Clock
  declare belt: Belt
  declare market: Market
  declare corporations: Corporations
  declare nextId: number
  declare held: boolean
  declare over: WorldOver | null
  /** The game won or lost, shown once some half days have passed: { result, halfDays } or null. */
  declare ending: Ending | null
  declare colonyDay: ColonyDay
  declare buildingsDay: BuildingsDay
  /** The other systems, set by the game once made: space (ships, fleets, missiles), aliens, events. */
  declare space: Space | null
  declare aliens: Aliens | null
  declare events: RandomEvents | null
  declare countdowns: Countdowns
  declare explosions: Explosions
  declare sensors: Sensors
  declare spies: Intelligence
  declare quarters: number
  /** The alien race's number (1-6), set by the game. */
  declare raceNumber: number
  /** The asteroid the first player looks at (its slot): the first seat's first asteroid. */
  declare current: number | null
  /** The alien race's home asteroid (its slot), set as the belt is laid out. */
  declare alienHome?: number
  /** Asteroids that flashed with a nuclear blast this pass (for the clients). */
  declare flashes: number[]
  /** What happened this tick that the clients show and sound: explosions, shots, launches, flashes. */
  declare happenings: Happening[]
  declare passFrame: number
  /** Frames since the game began, and the screen's wobble after a warp: steps left, the first frame it may come. */
  declare frames: number
  declare wobbling: number
  declare wobbleFrom: number
  /** Which frame of four the wobble's steps come on (the original's interrupt keeps its own beat). */
  declare wobbleBeat: number

  /**
   * @param options
   * @param options.data The exported tables: { belt, rules, military, scenarios, aliens }
   * @param options.catalogue
   * @param options.random
   * @param options.corporations The seats (the first player's made with the world when not given)
   */
  constructor ({ data, catalogue, random, corporations = null }: WorldOptions) {
    this.data = data
    this.catalogue = catalogue
    this.random = random
    this.clock = new Clock()
    this.belt = new Belt({ data: data.belt, random, lost: (a: Asteroid, cause: string) => this.lost(a, cause) })
    this.market = new Market({ catalogue, random })
    this.corporations = corporations || new Corporations()
    if (!this.corporations.count) this.seat(new Corporation())
    this.nextId = 1
    this.held = false
    this.over = null
    this.ending = null
    // A colony's corporation: the colonies' days are run for the corporations' colonies only
    const corporationOf = (a: Asteroid) => this.corporations.of(a)!
    const tell = (m: MessageFields, corporation: Corporation) => this.tell(corporation.seat, m)
    this.colonyDay = new ColonyDay({ catalogue, random, corporationOf, tell, steal: (a: Asteroid, names: string[]) => this.space ? this.space.steal(a, names) : null })
    this.buildingsDay = new BuildingsDay({
      catalogue,
      random,
      corporationOf,
      tell,
      world: {
        shipBuilt: (a: ColonyAsteroid, ship: string, weapons: string[]) => this.space && this.space.built(a, ship, weapons),
        turretShot: (a: ColonyAsteroid, b: Building, damage: number) => this.space && this.space.turretShot(a, b, damage),
        launch: (a: ColonyAsteroid) => this.space && this.space.siloDay(a),
        founded: (a: Asteroid) => this.founded(a)
      }
    })
    this.space = null
    this.aliens = null
    this.events = null
    this.countdowns = { meteors: 0, discovery: 0, sixth: 0, collision: 0 }
    this.explosions = new Explosions({
      random,
      screened: (a: Asteroid, row: number, column: number) => !!this.space && this.space.surface.screened(a, row, column),
      destroy: (a: Asteroid, b: Building) => this.destroyBuilding(a, b),
      happen: (event: Happening) => this.happen(event)
    })
    this.sensors = new Sensors({ world: this })
    this.spies = new Intelligence({ world: this })
    this.quarters = 0
    this.raceNumber = 0
    this.current = null
    this.flashes = []
    this.happenings = []
    this.passFrame = 0
    this.frames = 0
    this.wobbling = 0
    this.wobbleFrom = 0
    this.wobbleBeat = 0
  }

  static get PASS_FRAMES (): number { return 4 }

  /** Days between the viruses' spreading on the surfaces. */
  static get VIRUS_DAYS (): number { return 6 }

  id (): number {
    return this.nextId++
  }

  /** A corporation in the next seat: its Imperial transporter on its way, its free gravity field's days. */
  seat (corporation: Corporation): Corporation {
    this.corporations.add(corporation)
    corporation.transporter = this.market.newTransporter()
    corporation.nullifierDays = this.data.belt.start.startNullifierDays
    if (this.space && corporation.seat > 1) this.space.fleets.add('player', corporation.seat)
    return corporation
  }

  /**
   * The first seat's corporation: the one player's (the checks and tools of single play read it; the game's rules
   * ask for a corporation by its seat).
   */
  get corporation (): Corporation | null {
    return this.corporations.first
  }

  /**
   * A message for a corporation (its seat): with one seat a window that holds the game until read; with several a
   * corporation keeps at most WAITING, the oldest read (and paid) as new ones come.
   */
  tell (seat: number, message: MessageFields): void {
    const c = this.corporations.seat(seat)
    if (!c) return
    c.tell(message)
    if (this.corporations.several && c.messages.length > World.WAITING) c.read(c.messages[0].id)
  }

  static get WAITING (): number { return 32 }

  /** A message for every corporation still in the belt (the belt's own news). */
  tellAll (message: MessageFields): void {
    for (const c of this.corporations.in) this.tell(c.seat, message)
  }

  /** Every corporation's colonies: the players' asteroids with their colony, in the belt's order. */
  get colonies (): ColonyAsteroid[] {
    return this.belt.asteroids.filter((a): a is ColonyAsteroid => a.owner === 'player' && !!a.colony)
  }

  /** A corporation's colonies (its seat). */
  coloniesOf (seat: number): ColonyAsteroid[] {
    return this.belt.asteroids.filter((a): a is ColonyAsteroid => a.owner === 'player' && a.corporation === seat && !!a.colony)
  }

  get alienColonies (): ColonyAsteroid[] {
    return this.belt.asteroids.filter((a): a is ColonyAsteroid => a.owner === 'alien' && !!a.colony)
  }

  asteroid (slot: number | 'comet' | null | undefined): Asteroid | null {
    // The comet and no slot at all name no asteroid: the lookup finds nothing for them
    return (slot === null ? null : this.belt.slots[slot as number]) || null
  }

  /** Whether the world's time stands still (a message unread or a window open, with one seat only). */
  get stopped (): boolean {
    if (this.over) return true
    if (this.corporations.several) return false
    return this.held || this.corporations.first!.messages.length > 0
  }

  /** One frame. */
  frame (): void {
    if (this.stopped) return
    this.frames++
    this.shake()
    const marks = this.clock.advance()
    this.passFrame++
    if (this.passFrame >= World.PASS_FRAMES) {
      this.passFrame = 0
      this.pass()
    }
    if (marks.quarter) this.quarter(marks.half || marks.day)
    if (marks.half) this.half()
    if (marks.day) this.newDay()
  }

  /** A pass of the loop: one asteroid of the belt moves; the things in space and on the surfaces act. */
  pass (): void {
    this.belt.turn()
    if (this.space) this.space.pass()
  }

  /**
   * The quarter day: the storm, or else the ships and missiles in space (making way at the quarter of the half day
   * and the new day, `half`); the sensors' sweep on the first quarter of the game and every 32 quarters after.
   */
  quarter (half = false): void {
    this.quarters++
    if (this.events && this.events.storm > 0) this.events.quarter()
    else if (this.space) this.space.quarter(half)
    if (--this.countdowns.discovery < 0) {
      this.countdowns.discovery = this.data.belt.clock.discoveryQuarterDays - 1
      this.sensors.discover()
    }
  }

  /**
   * The half day: fleets, the comet, the aliens, the missiles and satellites built, the events, the transporter; the
   * game's end shown when its half days have passed.
   */
  half (): void {
    const day = this.clock.day
    if (this.space) this.space.fleetsDay()
    if (this.events) this.events.comet()
    if (this.aliens) this.aliens.day()
    for (const a of this.colonies) {
      if (a.stasis) continue
      this.buildingsDay.missiles(a, day)
      this.buildingsDay.satellites(a, day)
    }
    if (this.events) this.events.day()
    // Each corporation's Imperial transporter, the market's prices shared
    for (const c of this.corporations.in) {
      this.market.day(c.transporter!, this.coloniesOf(c.seat), {
        tell: (m) => this.tell(c.seat, m),
        arrives: (slot) => this.transporterArrives(slot, c),
        leaves: (slot) => this.warp(slot),
        pays: (amount) => {
          this.tell(c.seat, { text: 341, amount, pays: true })
          // One market for the belt: a corporation's sale moves the prices every corporation sees
          if (this.corporations.several) this.market.sold(c.transporter!.cargo)
        }
      })
    }
    if (this.ending && --this.ending.halfDays <= 0) {
      this.over = this.ending.result
      return
    }
    for (const c of this.corporations.in) {
      if (c.ending && --c.ending.halfDays <= 0) {
        c.out = c.ending.result
        c.ending = null
      }
    }
  }

  /** The new day: the date, the fleets, the comet, every colony's day and its buildings', the countdowns. */
  newDay (): void {
    const clock = this.clock
    clock.nextDay()
    for (const c of this.corporations.list) if (c.lowPopulationWarning) c.lowPopulationWarning--
    if (this.space) this.space.fleetsDay()
    if (this.events) this.events.comet()
    for (const a of this.colonies) {
      if (a.stasis || a.colony.founding) continue
      const result = this.colonyDay.day(a, clock.day)
      if (result === 'empty') this.emptied(a)
      else this.buildingsDay.dock(a)
    }
    for (const a of this.belt.asteroids) {
      if (!a.colony || a.stasis) continue
      // It has its colony (just seen)
      if (a.owner === 'player') this.buildingsDay.day(a as ColonyAsteroid, clock.day)
    }
    // The countdowns run from the game's first day: the viruses' spread on it and every 6th day after, the collision
    // warning on it and every 21st day after
    if (--this.countdowns.sixth < 0) {
      this.countdowns.sixth = World.VIRUS_DAYS - 1
      if (this.space) this.space.virusDay()
    }
    if (this.events) this.events.newDay()
    for (const c of this.corporations.list) {
      if (c.nullifierDays <= 0) continue
      c.nullifierDays--
      if (c.nullifierDays === 0) this.startNullifierEnds(c)
    }
    if (--this.countdowns.collision < 0) {
      this.countdowns.collision = this.data.belt.clock.collisionWarningDays - 1
      for (const w of this.belt.collisionWarnings()) this.tell(w.colony.corporation, { text: 290, asteroid: w.colony.name, other: w.other.name, speech: 6 })
    }
    if (clock.every(32)) this.belt.thaw()
    if (clock.day === 1) this.market.newYear()
  }

  /** The free gravity field of a corporation's first asteroid ends unless it has its own nullifier. */
  startNullifierEnds (corporation: Corporation): void {
    const home = this.asteroid(corporation.home)
    if (!home || !home.home || home.corporation !== corporation.seat || !home.colony) return
    home.nullifier = home.colony.countOf('GRAVITY NULLIFIER') > 0 && home.nullifier
  }

  /**
   * The Imperial transporter's warp gate opening or closing over an asteroid: watched, the screen flashes for 24
   * frames and wobbles (the original draws its flicker and its wobble from the game's random numbers, so they are
   * drawn here too).
   */
  warp (slot: number | null, wobble = true): void {
    if (slot === null || !this.space || !this.space.watched.has(slot)) return
    this.happen({ kind: 'warp', slot })
    for (let i = 0; i < World.WARP_FLASH_FRAMES; i++) this.random.next(4)
    if (wobble) this.wobble()
  }

  /**
   * The screen's wobble after a warp: 16 steps, each a sideways shift of up to half the steps left, one every fourth
   * frame once the flash is over (the original draws them in its frame interrupt, between the game's own draws). The
   * transporter's arrival waits for the whole wobble (`held`): nothing else happens meanwhile.
   */
  wobble (held = false): void {
    this.wobbling = World.WOBBLE_STEPS
    this.wobbleFrom = this.frames + World.WARP_FLASH_FRAMES + World.WOBBLE_DELAY
    if (!held) return
    while (this.wobbling) this.wobbleStep()
  }

  /** The frame's step of the wobble, when one is due. */
  shake (): void {
    if (!this.wobbling || this.frames < this.wobbleFrom || (this.frames & 3) !== this.wobbleBeat) return
    this.wobbleStep()
  }

  /** A step of the wobble: a sideways shift of up to half the steps left. */
  wobbleStep (): void {
    const k = --this.wobbling
    this.random.next((k >> 1) + 1)
  }

  static get WARP_FLASH_FRAMES (): number { return 24 }
  static get WOBBLE_STEPS (): number { return 16 }
  /** Frames from the warp to the first frame the wobble may come on, the flash's besides. */
  static get WOBBLE_DELAY (): number { return 3 }

  /** A corporation's Imperial transporter has come (its gate's flash, the ship): its blueprints ordered delivered. */
  transporterArrives (slot: number, c: Corporation): void {
    this.warp(slot, false)
    // The transporter itself, a ship of the sector's for its stay: it draws its picture's turn as every new ship
    this.random.next(8)
    if (this.space && this.space.watched.has(slot)) this.wobble(true)
    const brought = [...c.ordered]
    for (const b of brought) c.blueprints.add(b)
    c.ordered.clear()
    if (brought.length) this.tell(c.seat, { text: 416, blueprints: brought })
  }

  /** A colony founded (its C.P.U. done). */
  founded (asteroid: Asteroid): void {
    asteroid.learn(asteroid.corporation)
  }

  /**
   * A colony with nobody left: lost, every building blown up where it stands, then whatever is left on its cells
   * (a building that withstood the blast, an old building's ground) bare ground again.
   */
  emptied (asteroid: Asteroid): void {
    const colony = asteroid.colony!
    for (const b of colony.buildings.slice()) this.explosions.blast(asteroid, b, World.LOST_BLAST)
    asteroid.surface.scatter(this.random)
    asteroid.colony = null
    const owner = asteroid.owner
    asteroid.owner = 'none'
    asteroid.corporation = 0
    if (owner === 'alien') this.tellAll({ text: 316, amount: this.catalogue.military.bounty.enemyColony, pays: true })
    this.checkEnd()
  }

  /** The blast on each building of a colony lost. */
  static get LOST_BLAST (): number { return 120 }

  /** A building destroyed: gone, and what its loss means to its colony. */
  buildingLost (asteroid: Asteroid, building: Building): void {
    this.destroyBuilding(asteroid, building)
    if (asteroid.owner === 'alien' && this.aliens) this.aliens.buildingLost(asteroid, building)
  }

  /** A whole asteroid blown apart (the mega warhead, the large alien ship). */
  destroyAsteroid (asteroid: Asteroid): void {
    const owner = asteroid.owner
    if (owner === 'player') this.tell(asteroid.corporation, { text: 272, asteroid: asteroid.name })
    if (owner === 'alien') this.tellAll({ text: 316, amount: this.catalogue.military.bounty.enemyColony, pays: true })
    this.belt.remove(asteroid, 'destroyed')
  }

  /** An intelligence report on an asteroid for a corporation (right, or a guess). */
  intelligence (target: Asteroid, report: number, accurate: boolean, seat: number): ReportAnswer {
    return this.spies.report(target, report, accurate, seat)
  }

  /** A nuclear flash over an asteroid, for the clients watching it. */
  flash (asteroid: Asteroid): void {
    this.flashes.push(asteroid.slot)
    this.happen({ kind: 'flash', slot: asteroid.slot })
  }

  /** Something the clients show and sound: { kind, slot, cell, ... }. */
  happen (event: Happening): void {
    if (this.happenings.length < 64) this.happenings.push(event)
  }

  /** A building gone (destroyed or demolished): its cells bare ground again. */
  destroyBuilding (asteroid: Asteroid, building: Building): void {
    const colony = asteroid.colony!
    colony.remove(building)
    const ground = this.data.belt.tiles.bareGround
    asteroid.surface.clear(building.id, ground[this.random.next(ground.length)])
  }

  /** An asteroid lost from the belt (it left the sector or struck another). */
  lost (asteroid: Asteroid, cause: string): void {
    if (asteroid.owner === 'player' && (cause === 'collision' || cause === 'left')) this.tell(asteroid.corporation, { text: 277, asteroid: asteroid.name })
    if (this.space) this.space.asteroidLost(asteroid)
    this.checkEnd()
  }

  /**
   * The game won or lost: no alien colony left, or none of any corporation's. The world goes on until the end is
   * shown, at the fourth half day after (counted again from each loss that finds the game over). A corporation with
   * no asteroid left is out, shown to its player as the world's end is; the belt goes on for the others.
   */
  checkEnd (): void {
    if (this.over) return
    const alien = this.belt.asteroids.some((a) => a.owner === 'alien')
    const player = this.belt.asteroids.some((a) => a.owner === 'player')
    const result = this.aliens && !alien ? 'won' : !player ? 'lost' : null
    if (result) this.ending = { result, halfDays: World.END_HALF_DAYS }
    for (const c of this.corporations.in) {
      if (!this.belt.asteroids.some((a) => a.owner === 'player' && a.corporation === c.seat)) c.ending = { result: 'lost', halfDays: World.END_HALF_DAYS }
    }
  }

  static get END_HALF_DAYS (): number { return 4 }

  /**
   * A building ordered by a corporation on a colony of its own at a cell: answers null when it is put up, else the
   * text number of why not.
   */
  build (corporation: Corporation, asteroid: Asteroid | null, name: string, row: number, column: number): number | null {
    const kind = this.catalogue.byName[name]
    if (!kind || !asteroid || asteroid.owner !== 'player' || asteroid.corporation !== corporation.seat || !asteroid.colony) return 70
    const colony = asteroid.colony
    if (asteroid.stasis) return 105
    if (colony.founding || colony.population === 0) return 420
    if (kind.needsBlueprint && !corporation.owns(kind.needsBlueprint)) return 70
    if (colony.buildings.length >= this.catalogue.rules.colony.buildingsPerAsteroid) return 448
    const site = asteroid.surface.site(row, column, kind.cells)
    if (site === 'space') return 65
    if (site === 'occupied') return null
    if (site === 'obstructed') return 64
    if (name === 'LANDING PAD' && !asteroid.surface.isInterior(row, column)) return 284
    if (!corporation.pay('CONSTRUCTION', kind.cost)) return 154
    this.putUp(asteroid, kind, asteroid.surface.footprint(row, column, kind.cells))
    return null
  }

  /** A building put up on cells, under construction for its days. */
  putUp (asteroid: Asteroid, kind: BuildingPlan, cells: Cell[], days: number | undefined = kind.buildDays || kind.buildTime): Building {
    const owner = this.corporations.of(asteroid)
    const armour = kind.armour + (asteroid.owner === 'player' && owner && owner.owns('BUILDING ARMOUR') ? 10 : 0)
    const building = new Building({ id: this.id(), type: kind.type, cells, armour, days })
    // A kind with no build time (the aliens' nameless ones) stands at once but is never counted as finished
    if (!days) building.uncounted = true
    asteroid.colony!.add(building)
    asteroid.surface.place(building.id, cells)
    return building
  }

  /** A building pulled down by a corporation on its own colony. */
  demolish (corporation: Corporation, asteroid: Asteroid | null, id: number): void {
    if (!asteroid || asteroid.owner !== 'player' || asteroid.corporation !== corporation.seat || !asteroid.colony) return
    const b = asteroid.colony.building(id)
    if (!b || b.type === this.catalogue.type('C.P.U.')) return
    this.destroyBuilding(asteroid, b)
  }

  /** A corporation's colony founded on an asteroid (its seat): a C.P.U. going up. */
  colonise (asteroid: Asteroid, cpuDays: number, seat: number): Colony {
    asteroid.owner = 'player'
    asteroid.corporation = seat
    asteroid.learn(seat)
    asteroid.colony = new Colony({ owner: 'player', catalogue: this.catalogue })
    asteroid.colony.founding = this.catalogue.military.colony.sleepDays
    const cpu = this.catalogue.byName['C.P.U.']
    const cells = asteroid.surface.findPlace(this.random, cpu.cells)
    if (cells) this.putUp(asteroid, cpu, cells, cpuDays)
    return asteroid.colony
  }

  /** The whole world as plain data (a copy: later frames do not change it). */
  save (): WorldSave {
    // Filled by the loop: every key of SAVED
    const own = {} as WorldOwn
    const world: World = this
    const keep = <K extends keyof WorldOwn>(key: K) => { own[key] = world[key] }
    for (const key of World.SAVED) keep(key)
    const saved: WorldSave = {
      own,
      random: this.random.save(),
      clock: this.clock.save(),
      belt: this.belt.save(),
      corporations: this.corporations.save(),
      market: this.market.save(),
      space: this.space ? this.space.save() : null,
      aliens: this.aliens ? this.aliens.save() : null,
      events: this.events ? this.events.save() : null
    }
    // A copy as plain data, the same shape: later frames do not change it
    return JSON.parse(JSON.stringify(saved)) as WorldSave
  }

  /**
   * A saved world put back into this one, made by the game for the same race (its systems in place): every part's
   * state as it was saved.
   */
  load (saved: WorldSave): void {
    saved = JSON.parse(JSON.stringify(saved)) as WorldSave
    Object.assign(this, saved.own)
    this.countdowns = Object.assign({ meteors: 0, discovery: 0, sixth: 0, collision: 0 }, saved.own.countdowns)
    this.random.bytes = saved.random.slice()
    Object.assign(this.clock, saved.clock)
    this.belt.load(saved.belt, (a) => Asteroid.load(a, this.data.belt.tiles, this.catalogue))
    this.market.load(saved.market)
    if (saved.corporations) this.corporations.load(saved.corporations)
    else this.loadOne(saved)
    if (this.space && saved.space) this.space.load(saved.space)
    if (this.aliens && saved.aliens) this.aliens.load(saved.aliens)
    if (this.events && saved.events) this.events.load(saved.events)
  }

  /**
   * A world saved before the seats: its one corporation is the first seat's, with the transporter the market kept and
   * the free gravity field's days the world counted.
   */
  loadOne (saved: WorldSave & { corporations?: undefined, corporation: CorporationSave, market: { transporter: Transporter } }): void {
    const c = Object.assign(Corporation.load(saved.corporation), { seat: 1 })
    c.transporter = saved.market.transporter
    c.nullifierDays = saved.own.countdowns.startNullifier || 0
    const home = this.belt.slots.find((a) => a && a.home)
    c.home = home ? home.slot : this.current
    delete this.countdowns.startNullifier
    this.corporations.list = [c]
  }

  /** The world's own fields kept in a save (its parts save themselves). */
  static get SAVED () {
    return ['nextId', 'held', 'over', 'ending', 'countdowns', 'quarters', 'raceNumber', 'current', 'flashes', 'happenings', 'passFrame', 'frames', 'wobbling', 'wobbleFrom', 'wobbleBeat'] as const
  }
}

export { Colony }
