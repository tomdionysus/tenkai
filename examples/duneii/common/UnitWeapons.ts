// A unit's gun (a turret's is its script's: StructureFunctions): when its target is in range and it has reloaded, it turns its turret on it and
// fires a bullet at it (Bullets: it flies there and bursts), and tells the clients so they can play its sound.
// Where a shot bursts, and what it does there, is Impacts'. A target can be a unit, a structure or a tile (an
// Attack order on bare ground). The reload and the damage are the original's (OpenDUNE's Script_Unit_Fire): fireDelay x 2 movement ticks
// (adjusted to the game speed) and 0 or 1 more at random; a unit that fires twice (while above half its hit points)
// takes its second shot 5 movement ticks after the first; Troopers' shots beyond 2 tiles are missiles doing three
// quarters of the damage. A harvester under the computer rules, shot at by a soldier, drives at him (Map_MakeExplosion).

import { MapGrid } from './MapGrid.ts'
import { UnitMover } from './UnitMover.ts'
import { TileMath } from './TileMath.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { Impacts } from './Impacts.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'
import type { Target, UnitInfo } from './types.ts'

/** A tile attacked (an Attack order on bare ground): the tile and its centre. */
export interface GroundTarget {
  tile: number
  x: number
  y: number
  house?: undefined
  type?: undefined
}

/** What a target names: a unit, a structure or a tile. */
export type Targeted = Unit | Structure | GroundTarget

/** The options of {@link UnitWeapons}. */
export interface UnitWeaponsOptions {
  catalogue: Catalogue
  speed: GameSpeed
  mover: UnitMover
  impacts: Impacts
  bullets: Bullets
}

export class UnitWeapons {
  declare impacts: Impacts
  declare bullets: Bullets
  declare catalogue: Catalogue
  declare speed: GameSpeed
  declare mover: UnitMover

  /**
   * @param options
   * @param options.catalogue
   * @param options.speed The game speed (its adjustment of the reload)
   * @param options.mover Routes a provoked harvester
   * @param options.impacts Where shots burst
   * @param options.bullets The shots in flight
   */
  constructor ({ catalogue, speed, mover, impacts, bullets }: UnitWeaponsOptions) {
    this.impacts = impacts
    this.bullets = bullets
    this.catalogue = catalogue
    this.speed = speed
    this.mover = mover
  }

  // Game ticks a movement tick (the reload counts down on movement ticks, as Units moves)
  static get MOVEMENT () { return 2 }
  // The unit table's flag for units that fire twice
  static get FIRES_TWICE () { return 0x400 }
  static get SECOND_SHOT () { return 5 }
  static get TROOPERS (): number[] { return [3, 5] }
  static get MISSILE_RANGE () { return 2 }
  static get TROOPER_MISSILE () { return 22 }
  // How much firing brings a deviated unit back (OpenDUNE's Unit_Deviation_Decrease(u, 20) in Script_Unit_Fire)
  static get FIRING_STEADIES () { return 20 }
  static get HARVESTER () { return 16 }
  static get FOOT () { return 0 }
  static get MOVE () { return 1 }

  /** Whether a thing a target names is a structure (it has a size). */
  static isStructure (thing: Targeted): thing is Structure {
    return 'size' in thing && !!thing.size
  }

  /** Whether a thing a target names is a unit (it has a type, and no size). */
  static isUnit (thing: Targeted): thing is Unit {
    return thing.type !== undefined && !UnitWeapons.isStructure(thing)
  }

  /** The thing a target names, if it is still there: a unit, a structure, or a tile (always there). */
  resolve (battle: Battle, target: Target | null): Targeted | null {
    if (!target) return null
    if (target.tile !== undefined) {
      const [x, y] = TileMath.centre(target.tile)
      return { tile: target.tile, x, y }
    }
    // A unit inside a structure (a harvester in its refinery) cannot be hit
    if (target.unit !== undefined) { const u = battle.units.get(target.unit); return u && !u.inside ? u : null }
    if (target.structure !== undefined) return battle.structures.get(target.structure) || null
    return null
  }

  /** The distance in tiles from a tile to a thing (a structure's nearest tile). */
  reach (from: number, thing: Targeted): number {
    const tiles = UnitWeapons.isStructure(thing) ? thing.tiles : [thing.tile]
    let best = 99
    for (const t of tiles) best = Math.min(best, MapGrid.distance(from, t))
    return best
  }

  inRange (unit: Unit, thing: Targeted, range: number): boolean {
    return this.reach(unit.tile, thing) <= range
  }

  fire (battle: Battle, shooter: Unit): void {
    const info = this.catalogue.unit(shooter.type)
    if (!info.fireDistance || !shooter.target) return
    const target = this.resolve(battle, shooter.target)
    // Whoever its target is: the house's own too when ordered (the original allows friendly fire)
    if (!target) return
    if (!this.inRange(shooter, target, info.fireDistance)) return
    const at = UnitWeapons.isStructure(target) ? MapGrid.centre(target.tile) : target
    shooter.turret = UnitMover.facingOf(at.x - shooter.x, at.y - shooter.y)
    const now = battle.clock.timer
    if ((shooter.reloadUntil || 0) > now) return
    shooter.reloadUntil = now + this.reload(battle, shooter, info) * UnitWeapons.MOVEMENT
    let damage = info.damage
    let bullet = info.bulletType
    // A trooper's shot beyond 2 tiles is a missile, doing three quarters of the damage
    if (UnitWeapons.TROOPERS.includes(shooter.type) && this.reach(shooter.tile, target) > UnitWeapons.MISSILE_RANGE) {
      damage -= Math.floor(damage / 4)
      bullet = UnitWeapons.TROOPER_MISSILE
    }
    if (UnitWeapons.isUnit(target)) this.provoked(battle, target, shooter)
    battle.units.undeviate(battle, shooter, UnitWeapons.FIRING_STEADIES)
    this.bullets.fire(battle, { type: bullet, house: shooter.house, from: shooter, to: at, damage, target: UnitWeapons.isUnit(target) ? target : null, origin: shooter.id })
    battle.emit({ name: 'shot', data: { from: { x: shooter.x, y: shooter.y }, to: { x: at.x, y: at.y }, bullet, sound: info.bulletSound || 0 } })
  }

  /** Movement ticks until the next shot (OpenDUNE's Script_Unit_Fire's fireDelay). */
  reload (battle: Battle, shooter: Unit, info: UnitInfo): number {
    let delay = this.speed.adjust(info.fireDelay * 2, 1, 0xffff, true)
    if ((info.unitFlags & UnitWeapons.FIRES_TWICE) && shooter.hp > info.hitpoints / 2) {
      shooter.secondShot = !shooter.secondShot
      if (shooter.secondShot) delay = this.speed.adjust(UnitWeapons.SECOND_SHOT, 1, 10, true)
    } else shooter.secondShot = false
    return delay + (battle.random.next() & 1)
  }

  /** A harvester under the computer rules, shot at by a soldier, turns on him: it drives at him (to run him over). */
  provoked (battle: Battle, target: Unit, shooter: Unit): void {

    if (target.type !== UnitWeapons.HARVESTER || !battle.houses.computerRules(target.house)) return
    if (battle.houses.allied(target.house, shooter.house)) return
    if (this.catalogue.unit(shooter.type).movementType !== UnitWeapons.FOOT || target.inside) return
    // Already on its way somewhere (OpenDUNE's targetMove): it keeps going
    if (target.action === UnitWeapons.MOVE && target.route.length) return
    target.action = UnitWeapons.MOVE
    target.target = null
    this.mover.go(battle, target, shooter.tile)
  }
}
