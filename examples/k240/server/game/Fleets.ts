// The fleets of both sides and what they do twice a day: deploy to an asteroid, attack an enemy one, intercept an
// enemy fleet in space (a battle when they meet), guard an asteroid against fleets coming near, and turn for home when
// their losses pass what their retreat order allows.

import { Fleet } from './Fleet.ts'
import { Course } from './Course.ts'
import type { FleetOrderName, MilitaryData, Owner } from '../../common/types.ts'
import type { Asteroid } from './Asteroid.ts'
import type { FleetSave } from './Fleet.ts'
import type { Ship } from './Ship.ts'
import type { Space } from './Space.ts'
import type { World } from './World.ts'

/** The options of {@link Fleets}. */
export interface FleetsOptions {
  world: World
  space: Space
}

export class Fleets {
  declare world: World
  declare space: Space
  declare rules: MilitaryData['fleets']
  declare list: Fleet[]

  /**
   * @param options
   * @param options.world
   * @param options.space
   */
  constructor ({ world, space }: FleetsOptions) {
    this.world = world
    this.space = space
    this.rules = world.catalogue.military.fleets
    this.list = []
    this.add('player', 1)
    this.add('alien', 0)
  }

  /** A side's eight fleets (a corporation's by its seat). */
  add (owner: Owner, corporation: number): void {
    for (let n = 1; n <= this.rules.max; n++) this.list.push(new Fleet({ id: this.world.id(), owner, number: n, corporation }))
  }

  of (owner: Owner): Fleet[] {
    return this.list.filter((f) => f.owner === owner)
  }

  byId (id: number | null | undefined): Fleet | null {
    return this.list.find((f) => f.id === id) || null
  }

  /** A corporation's fleet by its number. */
  numbered (seat: number, number: number | undefined): Fleet | null {
    return this.list.find((f) => f.owner === 'player' && f.corporation === seat && f.number === number) || null
  }

  /** A corporation's fleets. */
  ofSeat (seat: number): Fleet[] {
    return this.list.filter((f) => f.owner === 'player' && f.corporation === seat)
  }

  /** A free fleet of a side (none of its ships), or null. */
  free (owner: Owner): Fleet | null {
    return this.of(owner).find((f) => !f.size && !f.ghost && f.state === 'idle') || null
  }

  ships (fleet: Fleet): Ship[] {
    return fleet.ships.map((id) => this.space.ship(id)).filter((s) => s !== null)
  }

  /** A ship joins a fleet (of its own side, at most 65): it waits where the fleet's other ships are. */
  join (ship: Ship, fleetId: number | null | undefined): boolean {
    const fleet = this.byId(fleetId)
    if (!fleet || fleet.owner !== ship.owner || fleet.size >= this.rules.maxShips) return false
    if (!fleet.size) {
      fleet.retreat = this.rules.defaultRetreatPercent
      fleet.at = ship.at
      if (ship.at === null) {
        fleet.x = ship.x
        fleet.y = ship.y
      }
    }
    this.leave(ship)
    fleet.ships.push(ship.id)
    ship.fleet = fleet.id
    ship.orders = null
    return true
  }

  /** A ship leaves its fleet (it stays where it is). */
  leave (ship: Ship): void {
    const fleet = this.byId(ship.fleet)
    ship.fleet = null
    if (!fleet) return
    fleet.ships = fleet.ships.filter((id) => id !== ship.id)
    if (!fleet.size && !fleet.ghost) this.reset(fleet)
  }

  reset (fleet: Fleet): void {
    Object.assign(fleet, { state: 'idle', before: 'idle', at: null, destination: null, enemy: null, guard: false, losses: 0, ghost: false, seen: false })
  }

  /** The fleet's ships leave the asteroid it is at for space. */
  depart (fleet: Fleet): void {
    const a = this.world.asteroid(fleet.at)
    if (a) {
      fleet.x = a.x
      fleet.y = a.y
      fleet.home = a.slot
    }
    fleet.at = null
    for (const s of this.ships(fleet)) {
      this.space.toSpace(s, null)
      s.x = fleet.x
      s.y = fleet.y
    }
  }

  /** The fleet's ships arrive over an asteroid. */
  arrive (fleet: Fleet, asteroid: Asteroid): void {
    fleet.at = asteroid.slot
    for (const s of this.ships(fleet)) {
      s.at = asteroid.slot
      this.space.relink(s)
      this.space.flight.arrive(s)
      s.height = 20
      if (s.code === 0x42 && fleet.owner === 'alien' && asteroid.owner === 'player') s.superheat = 80
    }
  }

  /**
   * A corporation orders its fleet: 'deploy', 'attack', 'intercept' (a fleet id), 'guard'; with a retreat. Another
   * corporation's asteroids and fleets are not targets.
   */
  order (fleet: Fleet | null, order: FleetOrderName, target: number | null | undefined, retreat?: number): number | null {
    if (!fleet || !fleet.size || fleet.state === 'battle') return 70
    if (typeof retreat === 'number' && Number.isInteger(retreat)) fleet.retreat = Math.max(0, Math.min(100, retreat))
    switch (order) {
      case 'guard':
        if (fleet.at === null) return 554
        fleet.guard = true
        fleet.state = 'guard'
        return null
      case 'deploy':
      case 'attack': {
        const a = this.world.asteroid(target)
        if (!a || !a.knownBy(fleet.corporation) || a.rivalOf(fleet.corporation)) return 70
        if (fleet.at !== null) this.depart(fleet)
        fleet.destination = a.slot
        fleet.number0 = a.number
        fleet.state = order
        fleet.guard = false
        if (order === 'attack') fleet.steel()
        if (this.world.space) this.world.tell(fleet.corporation, { text: order === 'attack' ? 214 : 213, fleet: fleet.number, speech: 20, quiet: true })
        return null
      }
      case 'intercept': {
        const enemy = this.byId(target)
        if (!enemy || enemy.owner === fleet.owner || enemy.at !== null) return 70
        if (fleet.at !== null) this.depart(fleet)
        fleet.enemy = enemy.id
        fleet.state = 'intercept'
        return null
      }
    }
    return 70
  }

  /** The fleets' half-day and new-day update. */
  day (half: boolean): void {
    if (this.world.events && this.world.events.storm > 0) return
    for (const fleet of this.list) {
      if (!fleet.size && !fleet.ghost) continue
      switch (fleet.state) {
        case 'deploy': this.deploy(fleet, true); break
        case 'attack':
          if (fleet.at === null) {
            if (half || this.twice(fleet)) this.deploy(fleet, false)
          } else if (fleet.beaten) this.retreat(fleet)
          break
        case 'intercept': if (half || this.twice(fleet)) this.intercept(fleet); break
        case 'guard': this.guardDay(fleet); break
        case 'home': this.deploy(fleet, true); break
        case 'battle': this.battleDay(fleet); break
      }
    }
  }

  /** The aliens' attacks and intercepts move twice a day for the Ax-Zilanth and the Tylarans. */
  twice (fleet: Fleet): boolean {
    return fleet.owner === 'alien' && [3, 4].includes(this.world.raceNumber)
  }

  /** A step toward the destination; on arrival the fleet orbits there. */
  deploy (fleet: Fleet, peaceful: boolean): void {
    const target = fleet.state === 'home' ? this.world.asteroid(fleet.home) : this.world.asteroid(fleet.destination)
    if (!target || (fleet.owner === 'player' && fleet.state === 'deploy' && !target.knownBy(fleet.corporation))) {
      if (fleet.ghost) return this.vanish(fleet)
      fleet.state = 'idle'
      return
    }
    if (fleet.owner === 'player' && fleet.state === 'deploy' && (target.owner === 'alien' || this.space.aliensAt(target).length)) {
      fleet.state = 'attack'
      fleet.steel()
    }
    const next = Course.step(fleet.x, fleet.y, target.x, target.y)
    fleet.x = next.x
    fleet.y = next.y
    for (const s of this.ships(fleet)) {
      s.facing = Course.facing(next.x - s.x, next.y - s.y)
      s.x = fleet.x
      s.y = fleet.y
    }
    if (!Course.near(fleet.x, fleet.y, target.x, target.y, this.rules.arriveWithin)) return
    if (fleet.ghost) {
      if (fleet.owner === 'alien' && fleet.seen) this.world.tellAll({ text: 538 })
      return this.vanish(fleet)
    }
    this.arrive(fleet, target)
    if (fleet.owner === 'player') this.world.tell(fleet.corporation, { text: 0, speech: 17, quiet: true })
    if (fleet.state === 'attack') {
      fleet.steel()
      return
    }
    fleet.state = fleet.guard ? 'guard' : 'idle'
  }

  /** A fleet turns for home: into space and back where it came from. */
  retreat (fleet: Fleet): void {
    this.depart(fleet)
    fleet.state = fleet.owner === 'player' ? 'deploy' : 'home'
    fleet.destination = fleet.home
  }

  intercept (fleet: Fleet): void {
    const enemy = this.byId(fleet.enemy)
    if (!enemy || enemy.at !== null || (!enemy.size && !enemy.ghost)) return this.goHome(fleet)
    const next = Course.step(fleet.x, fleet.y, enemy.x, enemy.y)
    fleet.x = next.x
    fleet.y = next.y
    for (const s of this.ships(fleet)) {
      s.x = fleet.x
      s.y = fleet.y
    }
    if (!Course.near(fleet.x, fleet.y, enemy.x, enemy.y, this.rules.interceptWithin)) return
    if (enemy.ghost) {
      if (fleet.owner === 'player') this.world.tell(fleet.corporation, { text: 539 })
      this.vanish(enemy)
      return this.goHome(fleet)
    }
    this.battle(fleet, enemy)
  }

  goHome (fleet: Fleet): void {
    if (fleet.at !== null) {
      fleet.state = 'idle'
      return
    }
    fleet.state = fleet.owner === 'player' ? 'deploy' : 'home'
    fleet.destination = fleet.home
  }

  vanish (fleet: Fleet): void {
    fleet.ghost = false
    for (const s of this.ships(fleet)) this.space.remove(s)
    fleet.ships = []
    this.reset(fleet)
  }

  /** Two fleets meet in space: a battle. */
  battle (a: Fleet, b: Fleet): void {
    for (const [f, e] of [[a, b], [b, a]]) {
      f.before = f.state
      f.state = 'battle'
      f.enemy = e.id
      f.steel()
    }
    for (const f of [a, b]) if (f.owner === 'player') this.world.tell(f.corporation, { text: 317, quiet: true, speech: 8 })
  }

  battleDay (fleet: Fleet): void {
    const enemy = this.byId(fleet.enemy)
    if (fleet.beaten || !fleet.size) {
      fleet.state = fleet.before === 'intercept' ? 'idle' : fleet.before
      this.retreat(fleet)
      return
    }
    if (!enemy || enemy.state !== 'battle' || enemy.enemy !== fleet.id || !enemy.size) {
      fleet.state = fleet.before === 'intercept' || fleet.before === 'battle' ? 'idle' : fleet.before
      if (fleet.state === 'idle') this.goHome(fleet)
    }
  }

  /** Guarding: the fleet keeps over its asteroid and goes for an enemy fleet in space coming near. */
  guardDay (fleet: Fleet): void {
    const a = this.world.asteroid(fleet.at)
    if (!a) {
      fleet.state = 'idle'
      return
    }
    const range = this.rules.guardRange
    const enemy = this.list.find((e) => e.owner !== fleet.owner && e.at === null && (e.size || e.ghost) && e.state !== 'idle' && e.state !== 'battle' &&
      Math.abs(e.x - a.x) <= range && Math.abs(e.y - a.y) <= range)
    if (!enemy) return
    this.depart(fleet)
    fleet.home = a.slot
    fleet.enemy = enemy.id
    fleet.state = 'intercept'
    if (fleet.owner === 'player') this.world.tell(fleet.corporation, { text: 317, quiet: true })
  }

  /** The ships of fleets in battle, by battle: [[ships...], ...]. */
  battles (): Ship[][] {
    const out: Ship[][] = []
    const done = new Set<number>()
    for (const f of this.list) {
      if (f.state !== 'battle' || done.has(f.id)) continue
      const e = this.byId(f.enemy)
      done.add(f.id)
      if (e) done.add(e.id)
      out.push(this.ships(f).concat(e ? this.ships(e) : []))
    }
    return out
  }

  /** A ship of a fleet lost: counted against the fleet. */
  lost (ship: Ship): void {
    const fleet = this.byId(ship.fleet)
    if (!fleet) return
    fleet.losses++
    fleet.ships = fleet.ships.filter((id) => id !== ship.id)
    if (!fleet.size) this.reset(fleet)
  }

  /** An asteroid gone: fleets there or bound there are left in space, idle. */
  asteroidLost (slot: number): void {
    for (const f of this.list) {
      if (f.at === slot) {
        f.at = null
        f.state = 'idle'
      }
      if (f.destination === slot && f.state !== 'battle') f.state = f.owner === 'player' ? 'idle' : 'home'
      if (f.home === slot) f.home = null
    }
  }

  save (): FleetSave[] {
    return this.list.map((f) => f.save())
  }

  load (saved: FleetSave[]): void {
    this.list = saved.map((f) => Fleet.load(f))
  }
}
