// Moves a unit along its route: towards the centre of the next tile, turning to face where it goes. Its speed is
// the original's (the Amiga program's $2ef54, OpenDUNE's Unit_SetSpeed): entering a tile it takes the ground's
// movementSpeed for its movement type, scaled by its movingSpeedFactor (and a harvester's load) and by the game
// speed, kept as whole 16ths of a tile a move and a fraction of 256 a movement tick; every movement tick (2 game
// ticks) the fraction adds up and each time it passes 256 the unit moves (the program's $2f000, Unit_MovementTick).
// A route that runs into something in the way is found again around it (other units standing still, structures);
// the route itself is the remake's own A* until the original's route finder is translated. A unit in the air sets its
// speed each move as the original's carryall does (slowing as it nears its goal or turns), whatever the game speed. Tracked vehicles and
// harvesters may drive onto an enemy foot soldier's tile (OpenDUNE's Unit_GetTileEnterScore and
// Unit_IsTileOccupied), never an ally's. A tile another unit is already stepping onto is taken: units never share.

import { MapGrid } from './MapGrid.ts'
import { FixedPoint } from './FixedPoint.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { Pathfinder, TileCost } from './Pathfinder.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'
import type { UnitInfo } from './types.ts'

/** Which other units a route goes round: those standing still (true), every one ('all'), or none (false). */
export type Avoid = boolean | 'all'

/** The options of a {@link UnitMover}. */
export interface UnitMoverOptions {
  catalogue: Catalogue
  pathfinder: Pathfinder
  speed: GameSpeed
}

export class UnitMover {
  declare catalogue: Catalogue
  declare pathfinder: Pathfinder
  declare speed: GameSpeed

  /**
   * @param options
   * @param options.catalogue
   * @param options.pathfinder
   * @param options.speed The game speed (its adjustment of speeds)
   */
  constructor ({ catalogue, pathfinder, speed }: UnitMoverOptions) {
    this.catalogue = catalogue
    this.pathfinder = pathfinder
    this.speed = speed
  }

  static get HARVESTER () { return 16 }
  static get SANDWORM () { return 25 }
  static get FREMEN () { return 3 }
  // Movement types
  static get FOOT () { return 0 }
  static get TRACKED () { return 1 }
  static get HARVESTER_MOVEMENT () { return 2 }
  static get WINGED () { return 4 }
  static get SABOTEUR () { return 6 }
  // Landscape kinds
  static get CONCRETE () { return 10 }
  static get STRUCTURE () { return 12 }
  // The object flag of structures a soldier can take (OpenDUNE's conquerable)
  static get CONQUERABLE () { return 7 }
  // Server ticks a unit waits behind something before looking for a way round
  static get PATIENCE () { return 6 }

  /**
   * What a step onto a tile costs this unit (0: it cannot go there), given the battle's occupancy: with `avoid`,
   * tiles where another unit stands still (or any other unit, when `avoid` is 'all') are closed too, but the goal.
   */
  costFor (battle: Battle, unit: Unit, avoid: Avoid = false): TileCost {
    const info = this.catalogue.unit(unit.type)
    const move = info.movementType
    return (tile) => {
      if (move === UnitMover.WINGED) return 1
      // Nothing on the ground leaves the scenario's playable area (OpenDUNE's Unit_GetTileEnterScore)
      if (!MapGrid.playable(tile, battle.view && battle.view.limits)) return 0
      const speed = this.catalogue.speedOn(UnitMover.groundOf(battle, tile), move)
      if (!speed) return 0
      // A structure's tiles are closed, but those of the refinery a harvester is called into (it may drive over any
      // of them to its pad, as the original's harvester drives into its refinery from any side: a pad hemmed in by
      // other structures is still reached), and an enemy's a soldier is sent into (to take it, or a saboteur to blow
      // it up)
      const s = battle.structures && battle.structures.at(tile)
      if (s) return unit.dock === s.id || this.mayEnter(battle, unit, s) ? 1 : 0
      if (avoid && tile !== unit.goal) {
        const other = battle.units.at(tile)
        if (other && other !== unit && !this.crushable(battle, unit, other) && (avoid === 'all' || !other.route.length)) return 0
      }
      return 1 + Math.floor((256 - speed) / 64)
    }
  }

  /**
   * A tile's ground for a unit's speed: the original's kind of its picture (partial and mostly rock faster on foot),
   * a structure's counting as concrete (OpenDUNE's Unit_StartMovement).
   */
  static groundOf (battle: Battle, tile: number): number {
    const kind = battle.landscape.type(tile)
    return kind === UnitMover.STRUCTURE ? UnitMover.CONCRETE : kind
  }

  /** Stops a unit, at a tile's middle: a step under way is finished first (the original never stops between tiles). */
  static stop (unit: Unit): void {
    const midStep = (unit.x & 255) !== 128 || (unit.y & 255) !== 128
    unit.route = midStep ? unit.route.slice(0, 1) : []
  }

  /**
   * Sets a unit off for a tile, round the units standing in the way. When the route stops short of it, the unit has
   * no way there (`noWay`) if there is none even through the other units (the ground or structures shut it off).
   */
  go (battle: Battle, unit: Unit, goal: number, avoid: Avoid = true): void {
    unit.goal = goal
    unit.route = this.pathfinder.route(unit.tile, goal, this.costFor(battle, unit, avoid))
    unit.speedTile = -1
    const end = unit.route.length ? unit.route[unit.route.length - 1] : unit.tile
    unit.noWay = false
    if (end === goal) return
    const free = avoid ? this.pathfinder.route(unit.tile, goal, this.costFor(battle, unit, false)) : unit.route
    unit.noWay = (free.length ? free[free.length - 1] : unit.tile) !== goal
  }

  /**
   * The unit's speed for a tile's ground (0-255; the program's $2ef54): its share of movingSpeedFactor, adjusted to
   * the game speed, as whole 16ths of a tile a move (at least 1) and 256ths a movement tick.
   */
  setSpeed (unit: Unit, info: UnitInfo, ground: number): void {
    unit.moveSpeed = 0
    unit.speedRemainder = 0
    unit.speedPerTick = 0
    let speed = ground
    // A harvester slows with its load (0-100 against 255: a full one at three fifths of its speed)
    if (unit.type === UnitMover.HARVESTER) speed = FixedPoint.mul(speed, 255 - unit.spice)
    if (speed === 0 || speed >= 256) return
    speed = FixedPoint.mul(info.movingSpeedFactor, speed)
    // Units in the air are not sped up or slowed by the game speed (OpenDUNE's Unit_SetSpeed)
    if (info.movementType !== UnitMover.WINGED) speed = this.speed.adjust(speed, 1, 255, true)
    let perTick = (speed << 4) & 0xffff
    speed >>= 4
    if (speed !== 0) perTick = 255
    else speed = 1
    unit.moveSpeed = speed & 0xff
    unit.speedPerTick = perTick & 0xff
  }

  /**
   * Whether a unit may go into another house's structure (OpenDUNE's Unit_IsValidMovementIntoStructure): a saboteur
   * into one it is sent to, a soldier on foot into one it is sent to that can be taken (conquerable).
   */
  mayEnter (battle: Battle, unit: Unit, s: Structure): boolean {
    if (battle.houses.allied(s.house, unit.house) || battle.structures.at(unit.goal) !== s) return false
    if (unit.type === UnitMover.SABOTEUR) return true
    const info = this.catalogue.unit(unit.type)
    return info.movementType === UnitMover.FOOT && ((this.catalogue.structure(s.type).objectFlags >> UnitMover.CONQUERABLE) & 1) === 1
  }

  /**
   * Whether the next tile is free for the unit to go on to: nothing stands there, and no other unit on the ground is
   * already on its way onto it (one that has left its tile's middle for it), so two never come to share a tile.
   */
  free (battle: Battle, unit: Unit, info: UnitInfo, next: number): boolean {
    if (!this.costFor(battle, unit)(next)) return false
    if (info.movementType === UnitMover.WINGED) return true
    const blocker = battle.units.at(next)
    if (blocker && blocker !== unit && !this.crushable(battle, unit, blocker)) return false
    for (const other of battle.units.all()) {
      if (other === unit || other.inside || !other.route.length || other.route[0] !== next || UnitMover.centred(other)) continue
      if (this.catalogue.unit(other.type).movementType === UnitMover.WINGED || this.crushable(battle, unit, other)) continue
      return false
    }
    return true
  }

  /** Whether a unit stands at its tile's middle (not between tiles). */
  static centred (unit: Unit): boolean {
    return (unit.x & 255) === 128 && (unit.y & 255) === 128
  }

  /**
   * Whether a unit may drive onto another's tile and over it: a tracked vehicle or harvester over an enemy on foot, a
   * sandworm onto any unit not the Fremen's (to swallow it).
   */
  crushable (battle: Battle, unit: Unit, other: Unit): boolean {
    if (other === unit || other.inside) return false
    if (unit.type === UnitMover.SANDWORM) return other.house !== UnitMover.FREMEN && other.house !== unit.house
    const move = this.catalogue.unit(unit.type).movementType
    if (move !== UnitMover.TRACKED && move !== UnitMover.HARVESTER_MOVEMENT) return false
    if (this.catalogue.unit(other.type).movementType !== UnitMover.FOOT) return false
    return !battle.houses.allied(unit.house, other.house)
  }

  /** A server tick's look at the way ahead: wait behind what is in it, then go round it (or stop beside the goal). */
  look (battle: Battle, unit: Unit): void {
    if (!unit.route.length) return
    const info = this.catalogue.unit(unit.type)
    const next = unit.route[0]
    if (this.free(battle, unit, info, next)) {
      unit.wait = 0
      return
    }
    unit.wait++
    if (unit.wait < UnitMover.PATIENCE) return
    unit.wait = 0
    // Something stands on the goal itself and the unit is beside it: it has come as far as it can
    if (next === unit.goal && unit.route.length === 1 && (unit.x & 255) === 128 && (unit.y & 255) === 128) {
      unit.route = []
      return
    }
    if (unit.goal >= 0) this.go(battle, unit, unit.goal, 'all')
  }

  /** One movement tick (every 2 game ticks); whether the unit moved. */
  step (battle: Battle, unit: Unit): boolean {
    if (!unit.route.length) return false
    const next = unit.route[0]
    const info = this.catalogue.unit(unit.type)
    const target = MapGrid.centre(next)
    const dx = target.x - unit.x
    const dy = target.y - unit.y
    // Only a unit at a tile's centre waits for the way to clear; one already on its way finishes the step
    if ((unit.x & 255) === 128 && (unit.y & 255) === 128 && !this.free(battle, unit, info, next)) return false
    const facing = UnitMover.facingOf(dx, dy)
    if (UnitMover.turn(unit, facing, info.turningSpeed * 8)) return false
    // An aircraft's speed: its script's, when it sets one (an ornithopter's), else slowing as it nears its goal
    if (info.movementType === UnitMover.WINGED) this.setSpeed(unit, info, unit.flySpeed || UnitMover.airSpeed(unit))
    else if (unit.speedTile !== next) {
      // Below half its hit points it goes a quarter slower (OpenDUNE's Unit_StartMovement)
      let ground = this.catalogue.speedOn(UnitMover.groundOf(battle, next), info.movementType)
      if (unit.hp < info.hitpoints / 2) ground -= ground >> 2
      this.setSpeed(unit, info, ground)
      unit.speedTile = next
    }
    if (!unit.moveSpeed) return false
    const sum = (unit.speedRemainder || 0) + this.speed.adjust(unit.speedPerTick, 1, 0x1ff, true)
    unit.speedRemainder = sum & 0xff
    if (!(sum & 0xff00)) return false
    const distance = Math.hypot(dx, dy)
    const move = unit.moveSpeed * 16
    if (distance <= move) {
      unit.x = target.x
      unit.y = target.y
      unit.route.shift()
    } else {
      unit.x += Math.round(dx * move / distance)
      unit.y += Math.round(dy * move / distance)
    }
    return true
  }

  /**
   * A flying unit's speed (0-255) as the original's carryall script sets it each time (OpenDUNE's
   * Script_Unit_MoveToTarget): a sixteenth of the distance left to its goal, in 256ths of a tile, kept from 25 to
   * 255, less as much as it has still to turn towards it.
   */
  static airSpeed (unit: Unit): number {
    if (unit.goal < 0) return 0
    const goal = MapGrid.centre(unit.goal)
    const dx = Math.abs(goal.x - unit.x)
    const dy = Math.abs(goal.y - unit.y)
    const distance = Math.max(dx, dy) + (Math.min(dx, dy) >> 1)
    const facing = UnitMover.facingOf(goal.x - unit.x, goal.y - unit.y)
    let diff = Math.abs(facing - unit.facing)
    if (diff > 128) diff = 256 - diff
    return Math.floor((Math.max(Math.min(distance >> 3, 255), 25) * (255 - diff) + 128) / 256)
  }

  /** The facing (0-255, 0 north, clockwise) of a direction. */
  static facingOf (dx: number, dy: number): number {
    const a = Math.atan2(dx, -dy)
    return (Math.round(a / (2 * Math.PI) * 256) + 256) & 255
  }

  /** Turns a unit towards a facing by at most `rate`; whether it is still turning. */
  static turn (unit: Unit, facing: number, rate: number): boolean {

    const diff = ((facing - unit.facing + 384) & 255) - 128
    if (Math.abs(diff) <= rate) {
      unit.facing = facing
      return false
    }
    unit.facing = (unit.facing + Math.sign(diff) * rate + 256) & 255
    return Math.abs(diff) > 32
  }
}
