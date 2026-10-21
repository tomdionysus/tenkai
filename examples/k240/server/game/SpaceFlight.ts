// Ships alone in space, moved as the original moves them: at every quarter day (none in a magnetic storm) the things
// out in space are seen to, the player's first and then the aliens', each side's in the order they went out; a ship
// takes one step of its orders a time. Flying to an asteroid (or back home) it moves a unit toward it only at the
// quarters of the half day and the new day, and once within reach it is over the asteroid: put over a cell drawn at
// random, its next step taken when the ships over that asteroid are seen to. A scout exploring flies toward its
// sector's centre the same way, finding what lies in the sector it is crossing, and reports from space.

import { Course } from './Course.ts'
import type { Owner } from '../../common/types.ts'
import type { Asteroid } from './Asteroid.ts'
import type { GivenOrders, Ship } from './Ship.ts'
import type { Space } from './Space.ts'
import type { World } from './World.ts'

/** The options of {@link SpaceFlight}. */
export interface SpaceFlightOptions {
  world: World
  space: Space
}

export class SpaceFlight {
  declare world: World
  declare space: Space

  /**
   * @param options
   * @param options.world
   * @param options.space The ships, their orders' other steps, the flight over a surface, the missiles
   */
  constructor ({ world, space }: SpaceFlightOptions) {
    this.world = world
    this.space = space
  }

  /** The sides in the order their things in space are seen to. */
  static get SIDES (): Owner[] { return ['player', 'alien'] }

  /** Half a sector's side: a sector is the box within this of its centre (above and left of it not counted). */
  static get SECTOR_REACH (): number { return 20 }

  /** Where a scout sent to sector 0 (the aliens' draw it) heads: the place the original reads before its table. */
  static get NO_SECTOR (): number[] { return [319, 160] }

  /** How near an alien scout must come to a colony of the player's to find it (across and down, not as far). */
  static get ALIEN_SIGHT (): number { return 32 }

  /**
   * A quarter day: each side's ships in space take a step, then its missiles fly on. `half` says whether it is the
   * quarter of the half day or the new day, when ships make way.
   */
  quarter (half: boolean): void {
    for (const owner of SpaceFlight.SIDES) {
      for (const ship of this.space.inSpace(owner)) {
        // A ship moved on (over an asteroid, lost) by one before it waits for its own turn there
        if (ship.at === null && !ship.fleet && this.space.ships.includes(ship)) this.step(ship, half)
      }
      this.space.missiles.quarter(owner)
    }
  }

  /** A ship's step in space: flying, exploring, or one taken at once (the scout's report). */
  step (ship: Ship, half: boolean): void {
    const o = ship.orders
    if (!o) return
    switch (o.steps[o.step]) {
      case 'fly':
        this.travel(ship, this.world.asteroid(o.target), half)
        break
      case 'return':
        this.travel(ship, this.world.asteroid(o.home), half)
        break
      case 'explore':
        if (half) this.explore(ship, o)
        break
      default:
        this.space.orders.pass(ship)
    }
  }

  /** A unit toward an asteroid at the half day and the new day; over it once within reach. */
  travel (ship: Ship, target: Asteroid | null, half: boolean): void {
    if (!target) {
      this.space.strand(ship)
      return
    }
    if (!half) return
    this.towards(ship, target.x, target.y)
    if (Course.near(ship.x, ship.y, target.x, target.y, this.world.catalogue.military.fleets.arriveWithin)) this.arrive(ship, target)
  }

  /** Over an asteroid from space: last among the ships there, put over a cell drawn at random. */
  arrive (ship: Ship, asteroid: Asteroid): void {
    ship.at = asteroid.slot
    ship.height = 20
    this.space.relink(ship)
    this.space.flight.arrive(ship)
    // A ship arrives by its orders' step (fly or return)
    ship.orders!.step++
  }

  /** A unit on toward a point (the ship keeps the turn it had: it shows in space as a point). */
  towards (ship: Ship, tx: number, ty: number): void {
    const next = Course.step(ship.x, ship.y, tx, ty)
    ship.x = next.x
    ship.y = next.y
  }

  /**
   * Exploring, at the half day and the new day: a unit toward the sector's centre. A corporation's scout then makes
   * known to it every asteroid not a corporation's nor known to it in the sector it is crossing, and is done once it
   * found any or reached the centre; the aliens' finds the corporations' colonies near it, and is done at the centre.
   */
  explore (ship: Ship, o: GivenOrders): void {
    const [tx, ty] = this.world.catalogue.military.sectors[o.sector - 1] || SpaceFlight.NO_SECTOR
    this.towards(ship, tx, ty)
    o.found = 0
    if (ship.x === tx && ship.y === ty) {
      o.step++
      return
    }
    if (ship.owner === 'alien') {
      this.sight(ship)
      return
    }
    const sector = this.world.catalogue.military.sectors.find(([cx, cy]) => this.inSector(ship.x, ship.y, cx, cy))
    if (!sector) return
    for (const a of this.world.belt.asteroids) {
      if (a.owner === 'player' || a.knownBy(ship.corporation)) continue
      if (a.main && this.world.aliens && this.world.aliens.cloaked) continue
      if (!this.inSector(a.x, a.y, sector[0], sector[1])) continue
      a.learn(ship.corporation)
      o.found++
    }
    if (o.found) o.step++
  }

  inSector (x: number, y: number, cx: number, cy: number): boolean {
    const r = SpaceFlight.SECTOR_REACH
    return x > cx - r && x <= cx + r && y > cy - r && y <= cy + r
  }

  /** An alien scout passing: the corporations' colonies near it are found. */
  sight (ship: Ship): void {
    if (!this.world.aliens) return
    const r = SpaceFlight.ALIEN_SIGHT
    for (const a of this.world.belt.asteroids) {
      if (a.owner === 'player' && Math.abs(a.x - ship.x) < r && Math.abs(a.y - ship.y) < r) this.world.aliens.found(a)
    }
  }
}
