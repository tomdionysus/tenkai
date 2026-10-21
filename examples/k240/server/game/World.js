// A game of K240 under way: the belt and its asteroids, the corporations (a seat each) and their colonies, the alien
// race, the ships, fleets and missiles, the market and the random events, all run frame by frame on the original's
// clock. A frame moves the clock; every fourth frame is a pass of the game's loop (an asteroid of the belt moves, the
// things in space and on the surfaces act); the quarter days, half days and days bring what they bring, in the
// original's order.
//
// The world's time stops while the player has a message to read or a window open (the original's rule for one
// player; with several seats nothing holds it).

import { Clock } from './Clock.js'
import { Belt } from './Belt.js'
import { Colony } from './Colony.js'
import { Building } from './Building.js'
import { ColonyDay } from './ColonyDay.js'
import { BuildingsDay } from './BuildingsDay.js'
import { Market } from './Market.js'
import { Sensors } from './Sensors.js'
import { Intelligence } from './Intelligence.js'
import { Asteroid } from './Asteroid.js'
import { Corporation } from './Corporation.js'
import { Corporations } from './Corporations.js'
import { Explosions } from './Explosions.js'

export class World {
  /**
   * @param {object} options
   * @param {object} options.data The exported tables: { belt, rules, military, scenarios, aliens }
   * @param {Catalogue} options.catalogue
   * @param {Random} options.random
   * @param {Corporations} options.corporations The seats (the first player's made with the world when not given)
   */
  constructor ({ data, catalogue, random, corporations = null }) {
    this.data = data
    this.catalogue = catalogue
    this.random = random
    this.clock = new Clock()
    this.belt = new Belt({ data: data.belt, random, lost: (a, cause) => this.lost(a, cause) })
    this.market = new Market({ catalogue, random })
    this.corporations = corporations || new Corporations()
    if (!this.corporations.count) this.seat(new Corporation())
    this.nextId = 1
    this.held = false
    this.over = null
    /** The game won or lost, shown once some half days have passed: { result, halfDays } or null. */
    this.ending = null
    const corporationOf = (a) => this.corporations.of(a)
    const tell = (m, corporation) => this.tell(corporation.seat, m)
    this.colonyDay = new ColonyDay({ catalogue, random, corporationOf, tell, steal: (a, names) => this.space ? this.space.steal(a, names) : null })
    this.buildingsDay = new BuildingsDay({
      catalogue,
      random,
      corporationOf,
      tell,
      world: {
        shipBuilt: (a, ship, weapons) => this.space && this.space.built(a, ship, weapons),
        turretShot: (a, b, damage) => this.space && this.space.turretShot(a, b, damage),
        launch: (a, b) => this.space && this.space.siloDay(a, b),
        founded: (a) => this.founded(a)
      }
    })
    /** The other systems, set by the game once made: space (ships, fleets, missiles), aliens, events. */
    this.space = null
    this.aliens = null
    this.events = null
    this.countdowns = { meteors: 0, discovery: 0, sixth: 0, collision: 0 }
    this.explosions = new Explosions({
      random,
      screened: (a, row, column) => !!this.space && this.space.surface.screened(a, row, column),
      destroy: (a, b) => this.destroyBuilding(a, b),
      happen: (event) => this.happen(event)
    })
    this.sensors = new Sensors({ world: this })
    this.spies = new Intelligence({ world: this })
    this.quarters = 0
    /** The alien race's number (1-6), set by the game. */
    this.raceNumber = 0
    /** The asteroid the first player looks at (its slot): the first seat's first asteroid. */
    this.current = null
    /** Asteroids that flashed with a nuclear blast this pass (for the clients). */
    this.flashes = []
    /** What happened this tick that the clients show and sound: explosions, shots, launches, flashes. */
    this.happenings = []
    this.passFrame = 0
    /** Frames since the game began, and the screen's wobble after a warp: steps left, the first frame it may come. */
    this.frames = 0
    this.wobbling = 0
    this.wobbleFrom = 0
    /** Which frame of four the wobble's steps come on (the original's interrupt keeps its own beat). */
    this.wobbleBeat = 0
  }

  static get PASS_FRAMES () { return 4 }

  /** Days between the viruses' spreading on the surfaces. */
  static get VIRUS_DAYS () { return 6 }

  id () {
    return this.nextId++
  }

  /** A corporation in the next seat: its Imperial transporter on its way, its free gravity field's days. */
  seat (corporation) {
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
  get corporation () {
    return this.corporations.first
  }

  /**
   * A message for a corporation (its seat): with one seat a window that holds the game until read; with several a
   * corporation keeps at most WAITING, the oldest read (and paid) as new ones come.
   */
  tell (seat, message) {
    const c = this.corporations.seat(seat)
    if (!c) return
    c.tell(message)
    if (this.corporations.several && c.messages.length > World.WAITING) c.read(c.messages[0].id)
  }

  static get WAITING () { return 32 }

  /** A message for every corporation still in the belt (the belt's own news). */
  tellAll (message) {
    for (const c of this.corporations.in) this.tell(c.seat, message)
  }

  /** Every corporation's colonies: the players' asteroids with their colony, in the belt's order. */
  get colonies () {
    return this.belt.asteroids.filter((a) => a.owner === 'player' && a.colony)
  }

  /** A corporation's colonies (its seat). */
  coloniesOf (seat) {
    return this.belt.asteroids.filter((a) => a.owner === 'player' && a.corporation === seat && a.colony)
  }

  get alienColonies () {
    return this.belt.asteroids.filter((a) => a.owner === 'alien' && a.colony)
  }

  asteroid (slot) {
    return this.belt.slots[slot] || null
  }

  /** Whether the world's time stands still (a message unread or a window open, with one seat only). */
  get stopped () {
    if (this.over) return true
    if (this.corporations.several) return false
    return this.held || this.corporations.first.messages.length > 0
  }

  /** One frame. */
  frame () {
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
  pass () {
    this.belt.turn()
    if (this.space) this.space.pass()
  }

  /**
   * The quarter day: the storm, or else the ships and missiles in space (making way at the quarter of the half day
   * and the new day, `half`); the sensors' sweep on the first quarter of the game and every 32 quarters after.
   */
  quarter (half = false) {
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
  half () {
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
      this.market.day(c.transporter, this.coloniesOf(c.seat), {
        tell: (m) => this.tell(c.seat, m),
        arrives: (slot) => this.transporterArrives(slot, c),
        leaves: (slot) => this.warp(slot),
        pays: (amount) => {
          this.tell(c.seat, { text: 341, amount, pays: true })
          // One market for the belt: a corporation's sale moves the prices every corporation sees
          if (this.corporations.several) this.market.sold(c.transporter.cargo)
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
  newDay () {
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
      if (a.owner === 'player') this.buildingsDay.day(a, clock.day)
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
  startNullifierEnds (corporation) {
    const home = this.asteroid(corporation.home)
    if (!home || !home.home || home.corporation !== corporation.seat || !home.colony) return
    home.nullifier = home.colony.countOf('GRAVITY NULLIFIER') > 0 && home.nullifier
  }

  /**
   * The Imperial transporter's warp gate opening or closing over an asteroid: watched, the screen flashes for 24
   * frames and wobbles (the original draws its flicker and its wobble from the game's random numbers, so they are
   * drawn here too).
   */
  warp (slot, wobble = true) {
    if (!this.space || !this.space.watched.has(slot)) return
    this.happen({ kind: 'warp', slot })
    for (let i = 0; i < World.WARP_FLASH_FRAMES; i++) this.random.next(4)
    if (wobble) this.wobble()
  }

  /**
   * The screen's wobble after a warp: 16 steps, each a sideways shift of up to half the steps left, one every fourth
   * frame once the flash is over (the original draws them in its frame interrupt, between the game's own draws). The
   * transporter's arrival waits for the whole wobble (`held`): nothing else happens meanwhile.
   */
  wobble (held = false) {
    this.wobbling = World.WOBBLE_STEPS
    this.wobbleFrom = this.frames + World.WARP_FLASH_FRAMES + World.WOBBLE_DELAY
    if (!held) return
    while (this.wobbling) this.wobbleStep()
  }

  /** The frame's step of the wobble, when one is due. */
  shake () {
    if (!this.wobbling || this.frames < this.wobbleFrom || (this.frames & 3) !== this.wobbleBeat) return
    this.wobbleStep()
  }

  /** A step of the wobble: a sideways shift of up to half the steps left. */
  wobbleStep () {
    const k = --this.wobbling
    this.random.next((k >> 1) + 1)
  }

  static get WARP_FLASH_FRAMES () { return 24 }
  static get WOBBLE_STEPS () { return 16 }
  /** Frames from the warp to the first frame the wobble may come on, the flash's besides. */
  static get WOBBLE_DELAY () { return 3 }

  /** A corporation's Imperial transporter has come (its gate's flash, the ship): its blueprints ordered delivered. */
  transporterArrives (slot, c) {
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
  founded (asteroid) {
    asteroid.learn(asteroid.corporation)
  }

  /**
   * A colony with nobody left: lost, every building blown up where it stands, then whatever is left on its cells
   * (a building that withstood the blast, an old building's ground) bare ground again.
   */
  emptied (asteroid) {
    const colony = asteroid.colony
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
  static get LOST_BLAST () { return 120 }

  /** A building destroyed: gone, and what its loss means to its colony. */
  buildingLost (asteroid, building) {
    this.destroyBuilding(asteroid, building)
    if (asteroid.owner === 'alien' && this.aliens) this.aliens.buildingLost(asteroid, building)
  }

  /** A whole asteroid blown apart (the mega warhead, the large alien ship). */
  destroyAsteroid (asteroid) {
    const owner = asteroid.owner
    if (owner === 'player') this.tell(asteroid.corporation, { text: 272, asteroid: asteroid.name })
    if (owner === 'alien') this.tellAll({ text: 316, amount: this.catalogue.military.bounty.enemyColony, pays: true })
    this.belt.remove(asteroid, 'destroyed')
  }

  /** An intelligence report on an asteroid for a corporation (right, or a guess). */
  intelligence (target, report, accurate, seat) {
    return this.spies.report(target, report, accurate, seat)
  }

  /** A nuclear flash over an asteroid, for the clients watching it. */
  flash (asteroid) {
    this.flashes.push(asteroid.slot)
    this.happen({ kind: 'flash', slot: asteroid.slot })
  }

  /** Something the clients show and sound: { kind, slot, cell, ... }. */
  happen (event) {
    if (this.happenings.length < 64) this.happenings.push(event)
  }

  /** A building gone (destroyed or demolished): its cells bare ground again. */
  destroyBuilding (asteroid, building) {
    const colony = asteroid.colony
    colony.remove(building)
    const ground = this.data.belt.tiles.bareGround
    asteroid.surface.clear(building.id, ground[this.random.next(ground.length)])
  }

  /** An asteroid lost from the belt (it left the sector or struck another). */
  lost (asteroid, cause) {
    if (asteroid.owner === 'player' && (cause === 'collision' || cause === 'left')) this.tell(asteroid.corporation, { text: 277, asteroid: asteroid.name })
    if (this.space) this.space.asteroidLost(asteroid)
    this.checkEnd()
  }

  /**
   * The game won or lost: no alien colony left, or none of any corporation's. The world goes on until the end is
   * shown, at the fourth half day after (counted again from each loss that finds the game over). A corporation with
   * no asteroid left is out, shown to its player as the world's end is; the belt goes on for the others.
   */
  checkEnd () {
    if (this.over) return
    const alien = this.belt.asteroids.some((a) => a.owner === 'alien')
    const player = this.belt.asteroids.some((a) => a.owner === 'player')
    const result = this.aliens && !alien ? 'won' : !player ? 'lost' : null
    if (result) this.ending = { result, halfDays: World.END_HALF_DAYS }
    for (const c of this.corporations.in) {
      if (!this.belt.asteroids.some((a) => a.owner === 'player' && a.corporation === c.seat)) c.ending = { result: 'lost', halfDays: World.END_HALF_DAYS }
    }
  }

  static get END_HALF_DAYS () { return 4 }

  /**
   * A building ordered by a corporation on a colony of its own at a cell: answers null when it is put up, else the
   * text number of why not.
   */
  build (corporation, asteroid, name, row, column) {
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
  putUp (asteroid, kind, cells, days = kind.buildDays || kind.buildTime) {
    const owner = this.corporations.of(asteroid)
    const armour = kind.armour + (asteroid.owner === 'player' && owner && owner.owns('BUILDING ARMOUR') ? 10 : 0)
    const building = new Building({ id: this.id(), type: kind.type, cells, armour, days })
    // A kind with no build time (the aliens' nameless ones) stands at once but is never counted as finished
    if (!days) building.uncounted = true
    asteroid.colony.add(building)
    asteroid.surface.place(building.id, cells)
    return building
  }

  /** A building pulled down by a corporation on its own colony. */
  demolish (corporation, asteroid, id) {
    if (!asteroid || asteroid.owner !== 'player' || asteroid.corporation !== corporation.seat || !asteroid.colony) return
    const b = asteroid.colony.building(id)
    if (!b || b.type === this.catalogue.type('C.P.U.')) return
    this.destroyBuilding(asteroid, b)
  }

  /** A corporation's colony founded on an asteroid (its seat): a C.P.U. going up. */
  colonise (asteroid, cpuDays, seat) {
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
  save () {
    const own = {}
    for (const key of World.SAVED) own[key] = this[key]
    return JSON.parse(JSON.stringify({
      own,
      random: this.random.save(),
      clock: this.clock.save(),
      belt: this.belt.save(),
      corporations: this.corporations.save(),
      market: this.market.save(),
      space: this.space ? this.space.save() : null,
      aliens: this.aliens ? this.aliens.save() : null,
      events: this.events ? this.events.save() : null
    }))
  }

  /**
   * A saved world put back into this one, made by the game for the same race (its systems in place): every part's
   * state as it was saved.
   */
  load (saved) {
    saved = JSON.parse(JSON.stringify(saved))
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
  loadOne (saved) {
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
    return ['nextId', 'held', 'over', 'ending', 'countdowns', 'quarters', 'raceNumber', 'current', 'flashes', 'happenings', 'passFrame', 'frames', 'wobbling', 'wobbleFrom', 'wobbleBeat']
  }
}

export { Colony }
