// Everything that moves between and over the asteroids: the ships of both sides (the corporations' and the aliens',
// alone under their orders, or in fleets), the missiles, and the harm done on surfaces. It runs the fights each pass (over the asteroid the player
// watches every pass, over the others a quarter as often, as the original's loop does), the lone ships and missiles in
// space each quarter day, the fleets twice a day, and the turrets' and silos' days for the colonies.
//
// The ships are kept in the order the original's lists hold them: a ship goes last when it is made, when it arrives
// over an asteroid and when it goes out into space, so the ships over an asteroid, or a side's in space, are seen to
// in the order they came.

import { Ship } from './Ship.js'
import { ShipOrders } from './ShipOrders.js'
import { Fleets } from './Fleets.js'
import { Combat } from './Combat.js'
import { Missiles } from './Missiles.js'
import { SurfaceDamage } from './SurfaceDamage.js'
import { OrbitFlight } from './OrbitFlight.js'
import { SpaceFlight } from './SpaceFlight.js'

export class Space {
  /**
   * @param {object} options
   * @param {World} options.world
   * @param {object} options.race The alien race (aliens.json), for its ships and guns
   */
  constructor ({ world, race }) {
    this.world = world
    this.race = race
    this.ships = []
    this.passes = 0
    /** The asteroids the players are watching (their slots): fights there run every pass. */
    this.watched = new Set()
    this.surface = new SurfaceDamage({ world })
    this.combat = new Combat({ world, surface: this.surface, race })
    this.missiles = new Missiles({ world, surface: this.surface })
    this.orders = new ShipOrders({ world, space: this })
    this.fleets = new Fleets({ world, space: this })
    this.flight = new OrbitFlight({ world })
    this.travel = new SpaceFlight({ world, space: this })
    this.inboundDay = -99
  }

  ship (id) {
    return this.ships.find((s) => s.id === id) || null
  }

  /** The ships over an asteroid (not in its hangar). */
  at (asteroid) {
    return this.ships.filter((s) => s.at === asteroid.slot)
  }

  /** A side's ships out in space, in the order they went out. */
  inSpace (owner) {
    return this.ships.filter((s) => s.at === null && s.owner === owner)
  }

  /** A ship moved into another of the original's lists (over an asteroid, into space): it goes last. */
  relink (ship) {
    const i = this.ships.indexOf(ship)
    if (i < 0) return
    this.ships.splice(i, 1)
    this.ships.push(ship)
  }

  aliensAt (asteroid) {
    return this.ships.filter((s) => s.at === asteroid.slot && s.owner === 'alien')
  }

  /** A cell over the asteroid for a ship to fly above: one with ground under it. */
  orbitCell (asteroid) {
    return this.surface.someCell(asteroid) || [16, 8]
  }

  /** A new ship of a corporation's (the asteroid's, unless a seat is given) over an asteroid (at a cell, or one with ground under it). */
  give (asteroid, kind, weapons = [], cell = null, seat = asteroid.corporation) {
    const k = this.world.catalogue.ship(kind)
    let armour = k.armour
    for (const w of weapons) {
      const e = w && this.world.catalogue.military.equipment[w]
      if (e) armour += e.armourBonus
    }
    if (kind === 'TRANSPORTER' && !weapons.length) {
      weapons = ['LASER', 'SHIELD X20']
      armour += 20
    }
    const ship = new Ship({ id: this.world.id(), owner: 'player', corporation: seat, kind, code: k.code, armour, speed: k.speed, weapons })
    ship.at = asteroid.slot
    ship.cell = cell || this.orbitCell(asteroid)
    // Every new ship draws its picture's turn; the deep-space ships do not keep it
    const facing = this.world.random.next(8)
    if (k.code < Space.DEEP_SPACE) ship.facing = facing
    ship.cargo = kind === 'TRANSPORTER' ? new Array(10).fill(0) : null
    this.ships.push(ship)
    return ship
  }

  /** The first of the deep-space ships' codes (the transporter). */
  static get DEEP_SPACE () { return 0x37 }

  /**
   * A new ship of the aliens' (by its code) over an asteroid: its picture's turn drawn; the small ships (codes below
   * 64) one time in five parked on a landing pad of the colony's if it has one, else, as the colony ships (64, 65),
   * flying over a cell drawn at random; the large ships (66 on) over the middle; the special ship at its own place.
   */
  alienShip (asteroid, code) {
    const kind = this.race.ships[code]
    let ship
    if (kind) ship = new Ship({ id: this.world.id(), owner: 'alien', kind: 'ALIEN ' + code, code, armour: kind.armour, speed: kind.speed, weapons: kind.weapons })
    else if (code === 0x4b) {
      const three = this.world.raceNumber === 3
      ship = new Ship({ id: this.world.id(), owner: 'alien', kind: 'ALIEN 75', code, armour: three ? 200 : 100, weapons: three ? [6, 6, 7, 10] : [7, 7, 7, 7] })
      asteroid.specialShip = true
    } else return null
    ship.at = asteroid.slot
    const random = this.world.random
    ship.facing = random.next(8)
    if (code === 0x4b) ship.cell = [21, 3]
    else if (code >= 0x42) ship.cell = [8, 8]
    else {
      let pad = null
      if (code < 0x40 && random.next(5) === 0) {
        const pads = asteroid.colony ? asteroid.colony.count(Space.ALIEN_LANDING_PAD) : 0
        if (pads) pad = asteroid.colony.buildings.filter((b) => b.type === Space.ALIEN_LANDING_PAD)[random.next(pads)] || null
      }
      if (pad) {
        ship.cell = pad.cells[0].slice()
        ship.landed = true
        ship.height = 0
        ship.altitude = 0
      } else {
        const column = random.next(16)
        ship.cell = [random.next(32), column]
      }
    }
    this.ships.push(ship)
    return ship
  }

  /** The aliens' landing pad (their building type). */
  static get ALIEN_LANDING_PAD () { return 106 }

  /** A ship built by a colony's yard or dock: to the hangar, or into orbit. */
  built (asteroid, kind, weapons) {
    if (kind === 'ORBITAL SPACE DOCK') {
      if (asteroid.spaceDock) {
        this.world.tell(asteroid.corporation, { text: 156, asteroid: asteroid.name })
        return
      }
      asteroid.spaceDock = true
    }
    const colony = asteroid.colony
    const hangar = colony && colony.hangar[kind]
    if (hangar && hangar.length < 20) {
      const k = this.world.catalogue.ship(kind)
      let armour = k.armour
      for (const w of weapons) {
        const e = w && this.world.catalogue.military.equipment[w]
        if (e) armour += e.armourBonus
      }
      hangar.push({ kind, armour, weapons: weapons.slice() })
      return
    }
    this.give(asteroid, kind, weapons)
  }

  /** A ship from the hangar out over its asteroid. */
  launchFromHangar (asteroid, kind, index) {
    const hangar = asteroid.colony && asteroid.colony.hangar[kind]
    if (!hangar || !hangar[index]) return null
    const [record] = hangar.splice(index, 1)
    const ship = this.give(asteroid, kind, record.weapons)
    ship.armour = record.armour
    return ship
  }

  /** A ship into its asteroid's hangar (its own corporation's), if it is a hangar's kind and there is room. */
  toHangar (ship) {
    const a = this.world.asteroid(ship.at)
    const hangar = a && a.colony && a.owner === 'player' && a.corporation === ship.corporation && a.colony.hangar[ship.kind]
    if (!hangar) {
      ship.orders = null
      return
    }
    if (hangar.length >= 20) {
      this.world.tell(a.corporation, { text: 172, asteroid: a.name })
      ship.orders = null
      return
    }
    hangar.push({ kind: ship.kind, armour: ship.armour, weapons: ship.weapons.slice() })
    this.remove(ship)
  }

  /**
   * A ship leaving an asteroid for space: at the asteroid's point, with an offset of its own drawn (a fleet's ships
   * do not sit on one point).
   */
  toSpace (ship, asteroid) {
    ship.at = null
    ship.landed = false
    this.relink(ship)
    if (asteroid) {
      ship.x = asteroid.x
      ship.y = asteroid.y
    }
    const random = this.world.random
    const dx = random.next(10) - 5
    ship.offset = [dx, random.next(10) - 5]
  }

  /** A ship with nowhere to go: it waits in space. */
  strand (ship) {
    ship.orders = null
  }

  remove (ship) {
    const i = this.ships.indexOf(ship)
    if (i >= 0) this.ships.splice(i, 1)
    if (ship.fleet) this.fleets.leave(ship)
  }

  /**
   * A ship destroyed (in a fight, by a warhead): gone, and counted against its fleet; bounties for some, to the
   * corporation that was there (its ships over the asteroid, else the asteroid's, else whose fleet it fought).
   */
  shipLost (ship, fought) {
    if (!this.ships.includes(ship)) return
    if (ship.code === 0x4b) {
      const a = this.world.asteroid(ship.at)
      if (a) a.cloakGenerator = false
    }
    const victor = ship.owner === 'alien' && fought ? this.victor(ship) : 0
    this.fleets.lost(ship)
    ship.fleet = null
    this.remove(ship)
    if (victor) {
      const bounty = this.world.catalogue.military.bounty
      if (ship.code === 66) this.world.tell(victor, { text: 0, amount: bounty.alienShipCode66, pays: true, quiet: true })
      if (ship.code === 67) this.world.tell(victor, { text: 0, amount: bounty.alienShipCode67, pays: true, quiet: true })
    }
  }

  /** The corporation (its seat) that fought an alien ship lost: with one seat, the one. */
  victor (ship) {
    const corporations = this.world.corporations
    if (!corporations.several) return 1
    const there = ship.at !== null && this.ships.find((s) => s.owner === 'player' && s.at === ship.at)
    if (there) return there.corporation
    const a = this.world.asteroid(ship.at)
    if (a && a.owner === 'player') return a.corporation
    const fleet = ship.fleet !== null && this.fleets.list.find((f) => f.owner === 'player' && f.enemy === ship.fleet)
    return fleet ? fleet.corporation : 0
  }

  /**
   * A colony started by a corporation's transporter (START NEW COLONY) over an asteroid with no building on it:
   * 30000 from the money and a C.P.U. going up (none on an asteroid of the aliens', the money paid all the same).
   * Over buildings, or over another corporation's asteroid, nothing happens. The transporter stays where it is.
   */
  colonise (ship, asteroid) {
    ship.orders = null
    const corporation = this.world.corporations.of(ship)
    if (!asteroid || !corporation || (asteroid.colony && asteroid.colony.buildings.length) || asteroid.rivalOf(ship.corporation)) return
    if (!corporation.pay('MONEY', this.world.catalogue.military.colony.cost)) {
      this.world.tell(ship.corporation, { text: 286, asteroid: asteroid.name })
      return
    }
    this.world.tell(ship.corporation, { text: 285, asteroid: asteroid.name })
    if (asteroid.owner === 'alien') return
    this.world.colonise(asteroid, this.world.catalogue.building(this.world.catalogue.type('C.P.U.')).buildDays, ship.corporation)
  }

  /** What a scout sees spying: buildings, ships, transporters, battleships. */
  spyCount (asteroid) {
    const ships = this.at(asteroid).filter((s) => s.owner !== 'player')
    return {
      buildings: asteroid.colony ? asteroid.colony.buildings.length : 0,
      ships: ships.length,
      transporters: ships.filter((s) => s.code === 0x40 || s.code === 0x37).length,
      battleships: ships.filter((s) => s.code === 0x43 || s.code === 0x38).length
    }
  }

  /** A turret's shot at a random enemy ship over its asteroid. */
  turretShot (asteroid, building, damage) {
    const enemies = this.ships.filter((s) => s.at === asteroid.slot && s.owner !== asteroid.owner)
    if (!enemies.length) return
    const t = enemies[this.world.random.next(enemies.length)]
    this.combat.hit(t, damage, asteroid.owner === 'alien')
  }

  siloDay (asteroid) {
    this.missiles.siloDay(asteroid, asteroid.owner)
  }

  /** The aliens' missiles seen coming: the INBOUND warning to the target's corporation, not more often than every 8 days. */
  inbound (target) {
    const a = this.world.asteroid(target)
    if (!a || a.owner !== 'player') return
    if (this.world.clock.days - this.inboundDay < 8) return
    this.inboundDay = this.world.clock.days
    this.world.tell(a.corporation, { text: 498, asteroid: a.name, speech: 7, quiet: true })
  }

  /** A nuclear flash: each ship over the asteroid destroyed one time in four. */
  nuclear (asteroid) {
    for (const s of this.at(asteroid)) if (this.world.random.next(4) === 0) this.shipLost(s, true)
  }

  /** A meteor falls on a colony: a blast on a random cell. */
  meteor (asteroid) {
    const cell = this.surface.someCell(asteroid)
    if (cell) this.surface.hit(asteroid, cell[0], cell[1], 20)
  }

  /** Whether every corporation in the belt has a transporter (a seat). */
  hasTransporter (seat = null) {
    if (seat !== null) return this.ships.some((s) => s.owner === 'player' && s.corporation === seat && s.kind === 'TRANSPORTER')
    return this.world.corporations.in.every((c) => this.hasTransporter(c.seat))
  }

  /**
   * A scout lost in deep space (the random event): the first of the corporations' scouts out in space (else
   * anywhere). Answers its corporation's seat, or 0 when there was none.
   */
  loseScout () {
    const scout = this.ships.find((s) => s.owner === 'player' && s.kind === 'SCOUTSHIP' && s.at === null) || this.ships.find((s) => s.owner === 'player' && s.kind === 'SCOUTSHIP')
    if (!scout) return 0
    this.remove(scout)
    return scout.corporation
  }

  /**
   * The Empire's reinforcements: a ship with fittings drawn at random (the first a gun or a surface weapon, the rest
   * anything but the static inducer and the warp generator) coming from near a point at the top of the sector to the
   * colony.
   */
  reinforce (asteroid, kind, from) {
    const random = this.world.random
    const k = this.world.catalogue.ship(kind)
    const names = this.world.catalogue.weapons.map((w) => w.name)
    const ship = this.give(asteroid, kind, [], [16, 8])
    const weapons = [random.next(8)]
    for (let i = 1; i < k.hardpoints; i++) {
      let code
      do code = random.next(16)
      while (code === 8 || code === 9)
      weapons.push(code)
    }
    ship.weapons = weapons.map((w) => names[w])
    for (const w of ship.weapons) {
      const e = this.world.catalogue.military.equipment[w]
      if (e) ship.armour += e.armourBonus
    }
    ship.at = null
    ship.y = random.next(8)
    ship.x = from + random.next(8) - 4
    // Once there it flies about over the colony, off into space now and then, and back
    ship.wanders = true
    ship.script = OrbitFlight.REINFORCEMENT.indexOf('travel')
    this.orders.give(ship, { goTo: asteroid.slot, then: 'patrol' })
  }

  /** Ships flown off by thieves: the first of the kinds over the asteroid, of its own corporation's. */
  steal (asteroid, names) {
    const ship = this.ships.find((s) => s.owner === 'player' && s.corporation === asteroid.corporation && s.at === asteroid.slot && names.includes(s.kind))
    if (!ship) return null
    this.remove(ship)
    return ship.kind
  }

  /** An asteroid gone: its ships, missiles bound for it and harm on it go too. */
  asteroidLost (asteroid) {
    for (const s of this.ships.slice()) if (s.at === asteroid.slot) this.shipLost(s, false)
    this.fleets.asteroidLost(asteroid.slot)
    this.missiles.clear(asteroid.slot)
    this.surface.clear(asteroid.slot)
  }

  /**
   * A pass: the ships over the asteroids seen to (those over the asteroids in view every pass, the others a quarter
   * as often, by their slots in turn; none in a stasis field), the player's before the aliens', each taking its
   * orders' next step or wandering, then counting down to its volley; the battles between fleets;
   * the warheads falling, the harm on the surfaces. `turn` names the slots' turn (0-3; -1 none) when the pass is the
   * original's played back.
   */
  pass (turn = null) {
    this.passes++
    if (turn === null) turn = this.passes & 3
    const asteroids = this.world.belt.asteroids
    const order = asteroids.filter((a) => this.watched.has(a.slot)).concat(asteroids.filter((a) => !this.watched.has(a.slot) && (a.slot & 3) === turn))
    for (const a of order) {
      if (a.stasis) continue
      const here = this.at(a)
      const ships = here.filter((s) => s.owner !== 'alien').concat(here.filter((s) => s.owner === 'alien'))
      for (const s of ships) {
        if (s.at !== a.slot || !this.ships.includes(s)) continue
        if (!s.fleet) this.orders.pass(s, this.watched.has(a.slot))
        if (s.at === a.slot && !s.orders && !s.fleet && !s.landed && (OrbitFlight.wanders(s) || s.wanders) && this.flight.wander(s, a) === 'away') {
          this.toSpace(s, a)
          this.orders.give(s, { goTo: a.slot, then: 'patrol' })
        }
        this.combat.ship(s, here, a)
      }
    }
    for (const ships of this.fleets.battles()) this.combat.pass(ships, null)
    this.missiles.pass()
    this.surface.pass(this.watched)
  }

  /** A quarter day: the lone ships and the missiles in space (`half`: the quarter of the half day or the new day). */
  quarter (half) {
    this.travel.quarter(half)
  }

  /** The half day and the new day: the fleets. */
  fleetsDay () {
    this.fleets.day(this.world.clock.frame === 50)
  }

  /** Every sixth day (the world counts them): the viruses spread on the surfaces. */
  virusDay () {
    this.surface.virusDay()
  }

  save () {
    return { ships: this.ships.map((s) => s.save()), fleets: this.fleets.save(), missiles: this.missiles.save(), surface: this.surface.save(), passes: this.passes, inboundDay: this.inboundDay, watched: [...this.watched] }
  }

  load (saved) {
    this.ships = saved.ships.map((s) => Ship.load(s))
    this.fleets.load(saved.fleets)
    this.missiles.load(saved.missiles)
    this.surface.load(saved.surface)
    this.passes = saved.passes
    this.inboundDay = saved.inboundDay
    this.watched = new Set(saved.watched || [])
  }
}
