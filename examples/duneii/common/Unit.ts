// One unit: what it is, whose it is, where it is (in 256ths of a tile), which way it and its turret face (0-255,
// 0 north, clockwise, as the original), its hit points, and what it is doing: its action (the original's action
// numbers), its target, its route, its harvest load. Plain state; Units moves it and UnitOrders decides it.

import type { CarryJob, FrigateJob, Target, ThopterFlight, UnitSnapshot } from './types.ts'

/** The options of a {@link Unit}. */
export interface UnitOptions {
  id: number
  type: number
  house: number
  x: number
  y: number
  facing?: number
  hp: number
  action?: number
}

export class Unit {
  declare id: number
  declare type: number
  declare house: number
  declare x: number
  declare y: number
  declare facing: number
  declare turret: number
  declare hp: number
  declare action: number
  /** Where it is going (a tile), or -1 */
  declare goal: number
  /** The unit or structure it attacks: { unit } or { structure } ids, or null */
  declare target: Target | null
  /** Tiles still to step through */
  declare route: number[]
  /** Ticks until it can fire again */
  declare reload: number
  /** A harvester's spice, 0 to 100 */
  declare spice: number
  /** Ticks spent on its current tile harvesting, or waiting */
  declare wait: number
  /** Its speed (UnitMover.setSpeed): 16ths of a tile a move, 256ths a movement tick, the fraction so far, and the tile it is for */
  declare moveSpeed: number
  declare speedPerTick: number
  declare speedRemainder: number
  declare speedTile: number
  /** The structure it is inside (a harvester in its refinery), or 0 */
  declare inside: number
  /** The structure it is driving onto to dock (a harvester's refinery), or 0 */
  declare dock: number
  /** The game tick of a harvester's next Harvest */
  declare harvestNext: number
  /** A harvester taking spice from its tile now */
  declare harvesting: boolean
  /** The tile a harvester last took spice from (where it goes back to after unloading), or -1 */
  declare lastSpice: number
  /** A carryall's job: { unit, to, lifted } (the unit it fetches or carries, where to, whether it has it), or null */
  declare carry: CarryJob | null
  /** Its team (the team's index + 1), or 0 */
  declare team: number
  /** Placed by the scenario or brought in by a reinforcement (OpenDUNE's byScenario): only such units join teams */
  declare byScenario: boolean
  /** A carryall's: the structure it is called to, to fetch its unit, or 0 */
  declare fetch: number
  /** The carryall a unit is carried by (or coming for it), or 0 */
  declare carriedBy: number
  /** A sandworm's: where it began (-1 before it first moves), meals left before it leaves, and the game tick it next acts */
  declare origin: number
  declare amount: number
  declare next: number
  /** An ornithopter's speed in the air, and its flight */
  declare flySpeed?: number
  declare thopter?: ThopterFlight
  /** Ticks left of a deviator's hold over it, and the house it belongs to meanwhile */
  declare deviated?: number
  declare ownHouse?: number
  /** Ticks left of its smoke */
  declare smoking?: number
  /** Whether its next shot is its second (the guns that fire twice) */
  declare secondShot?: boolean
  /** Whether its route stops short of its goal */
  declare noWay?: boolean
  /** A Devastator's: the game tick it blows up, and whether it has */
  declare destructAt?: number
  declare blown?: boolean
  /** A carryall that only visits (brought in for a job), and the tile it leaves by */
  declare visitor?: boolean
  declare exit?: number
  /** The game tick it may fire again */
  declare reloadUntil?: number
  /** A sandworm's: the tile it last paced, and the game tick it holds until */
  declare pacedAt?: number
  declare holdUntil?: number
  /** Run over by a tracked unit */
  declare crushed?: boolean
  /** A frigate's job */
  declare frigate?: FrigateJob

  constructor ({ id, type, house, x, y, facing = 0, hp, action = 3 }: UnitOptions) {
    this.id = id
    this.type = type
    this.house = house
    this.x = x
    this.y = y
    this.facing = facing
    this.turret = facing
    this.hp = hp
    this.action = action
    /** Where it is going (a tile), or -1 */
    this.goal = -1
    /** The unit or structure it attacks: { unit } or { structure } ids, or null */
    this.target = null
    /** Tiles still to step through */
    this.route = []
    /** Ticks until it can fire again */
    this.reload = 0
    /** A harvester's spice, 0 to 100 */
    this.spice = 0
    /** Ticks spent on its current tile harvesting, or waiting */
    this.wait = 0
    /** Its speed (UnitMover.setSpeed): 16ths of a tile a move, 256ths a movement tick, the fraction so far, and the tile it is for */
    this.moveSpeed = 0
    this.speedPerTick = 0
    this.speedRemainder = 0
    this.speedTile = -1
    /** The structure it is inside (a harvester in its refinery), or 0 */
    this.inside = 0
    /** The structure it is driving onto to dock (a harvester's refinery), or 0 */
    this.dock = 0
    /** The game tick of a harvester's next Harvest */
    this.harvestNext = 0
    /** A harvester taking spice from its tile now */
    this.harvesting = false
    /** The tile a harvester last took spice from (where it goes back to after unloading), or -1 */
    this.lastSpice = -1
    /** A carryall's job: { unit, to, lifted } (the unit it fetches or carries, where to, whether it has it), or null */
    this.carry = null
    /** Its team (the team's index + 1), or 0 */
    this.team = 0
    /** Placed by the scenario or brought in by a reinforcement (OpenDUNE's byScenario): only such units join teams */
    this.byScenario = false
    /** A carryall's: the structure it is called to, to fetch its unit, or 0 */
    this.fetch = 0
    /** The carryall a unit is carried by (or coming for it), or 0 */
    this.carriedBy = 0
    /** A sandworm's: where it began (-1 before it first moves), meals left before it leaves, and the game tick it next acts */
    this.origin = -1
    this.amount = 0
    this.next = 0
  }

  get tile (): number {
    return ((this.y >> 8) << 6) | (this.x >> 8)
  }

  /** Everything about it, for saving and sending (every field it has, so none is forgotten), and its tile. */
  snapshot (): UnitSnapshot {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(this)) {
      const v: unknown = this[k as keyof this]
      if (Array.isArray(v)) out[k] = v.slice()
      else if (v && typeof v === 'object') out[k] = Object.assign({}, v)
      else out[k] = v
    }
    out.tile = this.tile
    // Every field it has, as copied
    return out as UnitSnapshot
  }

  static from (s: UnitSnapshot): Unit {
    const { tile, route, ...rest } = s
    const u = new Unit(rest)
    Object.assign(u, rest)
    u.route = route.slice()
    return u
  }
}
