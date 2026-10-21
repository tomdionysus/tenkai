// The ornithopters, as the original's (UNIT.EMC's 'Thopter script; OpenDUNE's Unit_FindBestTargetEncoded for the
// targets): whatever their action, they fly. With an enemy target, an ornithopter makes runs at it: it flies straight
// at it at full speed (looking again every 5 game ticks) and, within 6 tiles, fires; having fired, it breaks away
// (speed 200, heading straight away from the target, looking every 30 game ticks) until it is more than 7 tiles off,
// and turns for another run. It starts by breaking away. With none, it circles (three turns of 10, 25 game ticks
// each, at speed 200) and then picks the best target anywhere its house has seen (TargetFinder); none, it waits 60 game ticks and circles again. (The script's Delays are in game ticks:
// OpenDUNE's General_Delay.) Its gun fires only from here (Units leaves it out).

import { MapGrid } from './MapGrid.ts'
import { TileMath } from './TileMath.ts'
import { UnitWeapons } from './UnitWeapons.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { TargetFinder } from './TargetFinder.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'

/** The options of {@link Ornithopters}. */
export interface OrnithoptersOptions {
  catalogue: Catalogue
  mover: UnitMover
  weapons: UnitWeapons
  targets: TargetFinder
}

export class Ornithopters {
  declare targets: TargetFinder
  declare catalogue: Catalogue
  declare mover: UnitMover
  declare weapons: UnitWeapons

  /**
   * @param options
   * @param options.catalogue
   * @param options.mover
   * @param options.weapons
   * @param options.targets
   */
  constructor ({ catalogue, mover, weapons, targets }: OrnithoptersOptions) {
    this.targets = targets
    this.catalogue = catalogue
    this.mover = mover
    this.weapons = weapons
  }

  static get ORNITHOPTER () { return 1 }
  static get WINGED () { return 4 }
  // The script's distances (256ths of a tile), speeds and waits (game ticks)
  static get FIRE_WITHIN () { return 1536 }
  static get TURN_BEYOND () { return 1792 }
  static get FAST () { return 255 }
  static get CRUISE () { return 200 }
  static get RUN_LOOK () { return 5 }
  static get AWAY_LOOK () { return 30 }
  static get CIRCLE_TURNS () { return 3 }
  static get CIRCLE_TURN () { return 10 }
  static get CIRCLE_WAIT () { return 25 }
  static get NOTHING_WAIT () { return 60 }
  // How far ahead a heading is flown to (tiles)
  static get AHEAD () { return 8 }

  think (battle: Battle, u: Unit): void {
    const now = battle.clock.timer
    if (!u.thopter) u.thopter = { away: true, next: 0, turns: 0, facing: u.facing }
    const t = u.thopter
    if (now < t.next) return
    const target = this.weapons.resolve(battle, u.target)
    // A tile attacked has no house, and is no ally
    if (target && !battle.houses.allied(u.house, target.house as number)) {

      const at = UnitWeapons.isStructure(target) ? MapGrid.centre(target.tile) : target
      const d = TileMath.distance(u.x, u.y, at.x, at.y)
      if (t.away) {
        u.flySpeed = this.speed(u, Ornithopters.CRUISE)
        // Far enough, or against the map's edge with nowhere further to go: it turns for its run
        const moving = this.head(battle, u, (TileMath.direction(at.x, at.y, u.x, u.y)) & 255)
        if (d > Ornithopters.TURN_BEYOND || !moving) t.away = false
        t.next = now + Ornithopters.AWAY_LOOK
        return
      }
      u.flySpeed = this.speed(u, Ornithopters.FAST)
      t.next = now + Ornithopters.RUN_LOOK
      if (d > Ornithopters.FIRE_WITHIN) {
        const tile = MapGrid.pack(at.x >> 8, at.y >> 8)
        if (u.goal !== tile || !u.route.length) this.mover.go(battle, u, tile)
      } else if (this.shoot(battle, u)) t.away = true
      // Not ready to fire: it flies on over the target and beyond (an aircraft never stands still)
      else if (!u.route.length) {
        const toward = TileMath.direction(u.x, u.y, at.x, at.y)
        if (!this.head(battle, u, toward)) this.head(battle, u, (toward + 128) & 255)
      }
      return
    }
    // Nothing to attack: a few turns of a circle, then a look for a target
    u.flySpeed = this.speed(u, Ornithopters.CRUISE)
    if (t.turns === 0) t.facing = u.facing
    if (t.turns < Ornithopters.CIRCLE_TURNS) {
      t.facing = (t.facing + Ornithopters.CIRCLE_TURN) & 255
      this.head(battle, u, t.facing)
      t.turns++
      t.next = now + Ornithopters.CIRCLE_WAIT
      return
    }
    t.turns = 0
    u.target = this.targets.best(battle, u)
    if (u.target) t.away = true
    else t.next = now + Ornithopters.NOTHING_WAIT
  }

  /** It flies on a heading: towards a place a few tiles ahead that way, kept on the map. Whether it can go on. */
  head (battle: Battle, u: Unit, facing: number): boolean {
    const [x, y] = TileMath.moveBy(u.x, u.y, facing, Ornithopters.AHEAD * 256)
    const tile = MapGrid.pack(Math.max(0, Math.min(63, x >> 8)), Math.max(0, Math.min(63, y >> 8)))
    if (MapGrid.distance(tile, u.tile) < 2) return false
    this.mover.go(battle, u, tile)
    return true
  }

  /** A speed the script sets (Script_Unit_SetSpeed): three quarters of it for one the scenario did not place. */
  speed (u: Unit, speed: number): number {
    return u.byScenario ? speed : Math.floor(speed * 192 / 256)
  }

  /** It fires at its target (Unit_Fire); whether it did. */
  shoot (battle: Battle, u: Unit): boolean {

    const before = u.reloadUntil || 0
    this.weapons.fire(battle, u)
    return (u.reloadUntil || 0) !== before
  }
}
