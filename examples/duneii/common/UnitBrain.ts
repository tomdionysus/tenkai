// What a unit does about its action, each tick: the original's actions (Attack, Move, Retreat, Guard, Area Guard,
// Harvest, Return, Stop, Ambush, Hunt, Deploy). The original runs each unit's script (UNIT.EMC) for this; until
// that is translated (TODO/ACTIVE/03h) these are the actions' plain meanings, with the harvesting loop in Harvesting. The
// carryalls are Airlift's, the ornithopters Ornithopters'.

import { MapGrid } from './MapGrid.ts'
import { UnitMover } from './UnitMover.ts'
import { UnitWeapons } from './UnitWeapons.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Harvesting } from './Harvesting.ts'
import type { Ornithopters } from './Ornithopters.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'
import type { Target, UnitInfo } from './types.ts'

/** The options of a {@link UnitBrain}. */
export interface UnitBrainOptions {
  catalogue: Catalogue
  mover: UnitMover
  weapons: UnitWeapons
  harvesting: Harvesting
  bullets?: Bullets | null
  ornithopters?: Ornithopters | null
}

export class UnitBrain {
  declare bullets: Bullets | null
  declare ornithopters: Ornithopters | null
  declare catalogue: Catalogue
  declare mover: UnitMover
  declare weapons: UnitWeapons
  declare harvesting: Harvesting

  /**
   * @param options
   * @param options.catalogue
   * @param options.mover
   * @param options.weapons
   * @param options.harvesting
   * @param options.bullets A Devastator's self-destruction
   * @param options.ornithopters The ornithopters' own ways
   */
  constructor ({ catalogue, mover, weapons, harvesting, bullets = null, ornithopters = null }: UnitBrainOptions) {
    this.bullets = bullets
    this.ornithopters = ornithopters
    this.catalogue = catalogue
    this.mover = mover
    this.weapons = weapons
    this.harvesting = harvesting
  }

  static get ATTACK () { return 0 }
  static get MOVE () { return 1 }
  static get RETREAT () { return 2 }
  static get GUARD () { return 3 }
  static get AREA_GUARD () { return 4 }
  static get HARVEST () { return 5 }
  static get RETURN () { return 6 }
  static get STOP () { return 7 }
  static get AMBUSH () { return 8 }
  static get HUNT () { return 11 }
  static get DEPLOY () { return 12 }
  static get DESTRUCT () { return 13 }
  static get SABOTAGE () { return 9 }
  // The Destruct action's waits (the script's Delay 60 and 30, in game ticks), and the reach of its explosions (32
  // sixteenths of a tile)
  static get DESTRUCT_FUSE () { return 60 }
  static get DESTRUCT_AFTER () { return 30 }
  static get DESTRUCT_REACH () { return 32 }
  static get HARVESTER () { return 16 }
  static get SANDWORM () { return 25 }
  static get ORNITHOPTER () { return 1 }

  think (battle: Battle, unit: Unit): void {
    // The sandworms are Sandworms'
    if (unit.type === UnitBrain.SANDWORM) return
    // The ornithopters fly their own way, whatever their action
    if (unit.type === UnitBrain.ORNITHOPTER && this.ornithopters) return this.ornithopters.think(battle, unit)
    const info = this.catalogue.unit(unit.type)
    if (unit.type === UnitBrain.HARVESTER) unit.harvesting = this.harvesting.shows(battle, unit)
    switch (unit.action) {
      case UnitBrain.ATTACK: return this.attack(battle, unit, info)
      case UnitBrain.MOVE:
      case UnitBrain.RETREAT:
        if (!unit.route.length) unit.action = this.defaultAction(battle, unit, info)
        return this.defend(battle, unit, info, info.fireDistance)
      case UnitBrain.GUARD: return this.defend(battle, unit, info, info.fireDistance)
      case UnitBrain.AREA_GUARD: return this.areaGuard(battle, unit, info)
      case UnitBrain.HARVEST:
      case UnitBrain.RETURN: return this.harvesting.think(battle, unit)
      case UnitBrain.AMBUSH: return this.ambush(battle, unit, info)
      case UnitBrain.HUNT: return this.hunt(battle, unit, info)
      case UnitBrain.DESTRUCT: return this.destruct(battle, unit)
      case UnitBrain.SABOTAGE: return this.sabotage(battle, unit)
      default:
    }
  }

  /**
   * A saboteur's Sabotage: to the nearest structure of another house (driving into it blows it up: Units'
   * enterStructure), looking again now and then as it goes.
   */
  sabotage (battle: Battle, unit: Unit): void {
    if (unit.route.length && battle.ticks % 20 !== unit.id % 20) return
    let best: Structure | null = null
    let bestD = Infinity
    for (const s of battle.structures.all()) {
      if (s.dying || battle.houses.allied(s.house, unit.house)) continue
      const d = MapGrid.distance(s.tile, unit.tile)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    if (best && unit.goal !== best.tile) this.mover.go(battle, unit, best.tile)
  }

  /**
   * A Devastator destroying itself (UNIT.EMC's Destruct): it stops and blinks, after a while goes up in eight Death
   * Hand explosions, and a little later is gone.
   */
  destruct (battle: Battle, unit: Unit): void {
    const now = battle.clock.timer
    if (!unit.destructAt) {
      UnitMover.stop(unit)
      unit.target = null
      unit.destructAt = now + UnitBrain.DESTRUCT_FUSE
      battle.emit({ name: 'blink', data: { unit: unit.id } })
      return
    }
    if (now < unit.destructAt) return
    if (!unit.blown) {
      unit.blown = true
      unit.destructAt = now + UnitBrain.DESTRUCT_AFTER
      if (this.bullets) this.bullets.explosionMultiple(battle, unit.x, unit.y, UnitBrain.DESTRUCT_REACH)
      return
    }
    unit.hp = 0
  }

  /**
   * The action a unit takes when its order is done (OpenDUNE's Unit_SetActionDefault through UNIT.EMC): its type's
   * default for a player's unit (Guard; Stop for a harvester), its computer action for the computer's (Hunt;
   * Harvest for a harvester).
   */
  defaultAction (battle: Battle, unit: Unit, info: UnitInfo): number {
    return battle.houses.computerRules(unit.house) ? info.actionAI : info.actionsPlayer[3]
  }

  /** Attacks its target: closes in until in range, then holds (the weapons fire); back to guard once it is gone. */
  attack (battle: Battle, unit: Unit, info: UnitInfo): void {
    const target = this.weapons.resolve(battle, unit.target)
    // An attack holds whoever the target is (an order may pick the house's own)
    if (!target) {
      unit.target = null
      unit.action = UnitBrain.GUARD
      UnitMover.stop(unit)
      return
    }
    if (!info.fireDistance) return
    if (this.weapons.inRange(unit, target, info.fireDistance)) {
      // In range: it stops, but only at a tile's middle (a step under way is finished first, as the original's)
      UnitMover.stop(unit)
      return
    }
    const goal = UnitWeapons.isStructure(target) ? target.tile : target.tile
    if (!unit.route.length || (battle.ticks % 20 === unit.id % 20 && unit.goal !== goal)) this.mover.go(battle, unit, goal)
  }

  /** Fires at an enemy within range without leaving its place. */
  defend (battle: Battle, unit: Unit, info: UnitInfo, range: number): void {
    if (!info.fireDistance) return
    const current = this.weapons.resolve(battle, unit.target)
    if (current && current.house !== unit.house && this.weapons.inRange(unit, current, range)) return
    const enemy = this.nearestEnemy(battle, unit, range)
    unit.target = enemy
  }

  /** Goes after enemies that come within its sight, firing as it closes. */
  areaGuard (battle: Battle, unit: Unit, info: UnitInfo): void {
    const enemy = this.nearestEnemy(battle, unit, Math.max(info.fireDistance, info.fogUncoverRadius + 2))
    if (enemy) {
      unit.target = enemy
      unit.action = UnitBrain.ATTACK
    }
  }

  /** Waits unseen until an enemy comes within sight, then hunts. */
  ambush (battle: Battle, unit: Unit, info: UnitInfo): void {
    if (this.nearestEnemy(battle, unit, Math.max(2, info.fogUncoverRadius + 1))) unit.action = UnitBrain.HUNT
  }

  /** Goes after the nearest enemy anywhere. */
  hunt (battle: Battle, unit: Unit, info: UnitInfo): void {
    const enemy = this.nearestEnemy(battle, unit, 64)
    if (!enemy) return
    unit.target = enemy
    unit.action = UnitBrain.ATTACK
  }

  /** The nearest enemy unit or structure within a range of tiles, as a target, or null. */
  nearestEnemy (battle: Battle, unit: Unit, range: number): Target | null {
    let best: Target | null = null

    let bestD = range + 1
    for (const other of battle.units.all()) {
      if (other.inside || other.house === unit.house || this.catalogue.unit(other.type).movementType === 4 && other.type >= 19) continue
      if (other.type >= 19 && other.type <= 24) continue
      const d = MapGrid.distance(unit.tile, other.tile)
      if (d < bestD) {
        bestD = d
        best = { unit: other.id }
      }
    }
    for (const s of battle.structures.all()) {
      if (s.house === unit.house) continue
      const d = this.weapons.reach(unit.tile, s)
      if (d < bestD) {
        bestD = d
        best = { structure: s.id }
      }
    }
    return best
  }
}
