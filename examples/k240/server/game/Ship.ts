// A ship, the player's or the aliens': its kind, armour and hardpoints, and where it is: over an asteroid (flying
// above its surface, at a cell, at a height), landed on a cell, or out in space at a point of the sector. A ship
// alone follows its orders, a list of steps; a ship of a fleet goes where the fleet goes. In a fight it fires all its
// hardpoints once a cycle.

import type { Cell, Fitting, Owner, ShipStep } from '../../common/types.ts'

/** Where a ship is in landing (OrbitFlight.land), or in settling as the aliens' colony ship (ShipOrders). */
export type Landing = 'out' | 'pick' | 'approach' | 'descend' | 'flying' | 'there'

/** A ship's orders: its steps, the one it is on, where it goes and returns, its sector, the fleet it joins. */
export interface GivenOrders {
  steps: ShipStep[]
  step: number
  target: number | null
  home: number | null
  sector: number
  fleet: number | null
  /** Asteroids a scout found exploring. */
  found: number
  /** The climb before leaving is done. */
  climbed?: boolean
  landing?: Landing
}

/** The options of a {@link Ship}. */
export interface ShipOptions {
  id: number
  owner: Owner
  kind: string
  code: number
  armour: number
  speed?: number
  weapons?: Fitting[]
  corporation?: number
}

/** A ship as saved: its own fields. */
export type ShipSave = Omit<Ship, 'inSpace' | 'save'>

export class Ship {
  declare id: number
  declare owner: Owner
  declare corporation: number
  declare kind: string
  declare code: number
  declare armour: number
  declare speed: number
  declare weapons: Fitting[]
  /** The asteroid it is at (its slot), or null in space. */
  declare at: number | null
  /** Over the asteroid: its cell and height above the ground (0 landed). */
  declare cell: Cell
  declare height: number
  declare landed: boolean
  /** How high it flies, as the original counts it: 50 at most, 26 once it has climbed off the ground, 0 landed. */
  declare altitude: number
  /** In space: its point. */
  declare x: number
  declare y: number
  declare facing: number
  /** Its fleet's id, or null. */
  declare fleet: number | null
  /** Its orders, or null (patrolling where it is). */
  declare orders: GivenOrders | null
  /** The fight: passes to the next volley, a disabled count, the deflector, the warp shield. */
  declare fire: number
  declare disabled: number
  declare deflector: boolean
  declare warp: { on: boolean, cycles: number }
  /** The large alien ship's engines: days to critical once over a colony, or 0. */
  declare superheat: number
  /** Colonists carried (the aliens' colony ships). */
  declare colonists: number
  /** A transporter's ore, by ore (null for other kinds). */
  declare cargo?: number[] | null
  /** Its offset from its point in space (a fleet's ships do not sit on one point). */
  declare offset?: [number, number]
  /** Over a surface (OrbitFlight): its place within its cell, its waypoint, its script's step, its side, the row kept. */
  declare within?: [number, number]
  declare waypoint?: Cell | null
  declare script?: number
  declare side?: number
  declare keptRow?: number
  /** The Empire's reinforcements: it flies about over its colony, off into space now and then. */
  declare wanders?: boolean
  /** The aliens' troop carrier set to land its troops. */
  declare landing?: boolean
  /** The aliens' colony ship's mission. */
  declare mission?: 'colony' | null
  /** An alien scout sent exploring. */
  declare alienScout?: boolean

  /**
   * @param options
   * @param options.id
   * @param options.owner 'player' (a corporation's) or 'alien'
   * @param options.corporation The corporation's seat (a player's ship), else 0
   * @param options.kind The kind's name (the aliens' ships by their code: 'ALIEN 60')
   * @param options.code The object type it is drawn as
   * @param options.armour
   * @param options.speed
   * @param options.weapons Up to six fittings: names (the player's) or codes 0-15 (the aliens'), null empty
   */
  constructor ({ id, owner, kind, code, armour, speed = 1, weapons = [], corporation = 0 }: ShipOptions) {
    this.id = id
    this.owner = owner
    this.corporation = corporation
    this.kind = kind
    this.code = code
    this.armour = armour
    this.speed = speed
    this.weapons = weapons.slice(0, 6)
    /** The asteroid it is at (its slot), or null in space. */
    this.at = null
    /** Over the asteroid: its cell and height above the ground (0 landed). */
    this.cell = [16, 8]
    this.height = 20
    this.landed = false
    /** How high it flies, as the original counts it: 50 at most, 26 once it has climbed off the ground, 0 landed. */
    this.altitude = 50
    /** In space: its point. */
    this.x = 0
    this.y = 0
    this.facing = 0
    /** Its fleet's id, or null. */
    this.fleet = null
    /** Its orders: { steps, step, target, home, sector, wait } or null (patrolling where it is). */
    this.orders = null
    /** The fight: passes to the next volley, a disabled count, the deflector, the warp shield. */
    this.fire = 0
    this.disabled = 0
    this.deflector = false
    this.warp = { on: false, cycles: 0 }
    /** The large alien ship's engines: days to critical once over a colony, or 0. */
    this.superheat = 0
    /** Colonists carried (the aliens' colony ships). */
    this.colonists = 0
  }

  get inSpace (): boolean {
    return this.at === null
  }

  save (): ShipSave {
    return Object.assign({}, this)
  }

  static load (saved: ShipSave): Ship {
    const ship = Object.assign(new Ship({ id: saved.id, owner: saved.owner, kind: saved.kind, code: saved.code, armour: saved.armour }), saved)
    // Saved before the seats: the one player's ships are the first seat's
    if (ship.owner === 'player' && !ship.corporation) ship.corporation = 1
    return ship
  }
}
