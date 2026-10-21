// A fleet: up to 65 ships moving as one through space under one order (deploy, attack, intercept, guard), with the
// losses that make it turn for home. Each corporation has eight, the aliens eight; a ghost fleet (the Swixarans'
// trick) has no ships at all.

import type { FleetState, Owner } from '../../common/types.ts'

/** The options of a {@link Fleet}. */
export interface FleetOptions {
  id: number
  owner: Owner
  number: number
  corporation?: number
}

/** A fleet as saved: its own fields. */
export type FleetSave = Omit<Fleet, 'size' | 'beaten' | 'steel' | 'save'>

export class Fleet {
  declare id: number
  declare owner: Owner
  declare corporation: number
  declare number: number
  /** 'idle', 'deploy', 'attack', 'intercept', 'guard', 'battle', 'home' (the aliens' going home). */
  declare state: FleetState
  declare before: FleetState
  /** Its ships' ids. */
  declare ships: number[]
  /** At an asteroid (its slot), or null in space. */
  declare at: number | null
  declare x: number
  declare y: number
  /** The asteroid it makes for (its slot) and the one it came from. */
  declare destination: number | null
  declare home: number | null
  /** The destination's number when the order was given. */
  declare number0?: number
  /** The fleet it chases or fights (its id). */
  declare enemy: number | null
  declare retreat: number
  declare threshold: number
  declare losses: number
  declare guard: boolean
  declare ghost: boolean
  /** Seen by the player's sensors (an enemy fleet shown in space). */
  declare seen: boolean

  /**
   * @param options
   * @param options.id
   * @param options.owner 'player' or 'alien'
   * @param options.number 1-8 within its side (a corporation's own eight)
   * @param options.corporation The corporation's seat (a player's fleet), else 0
   */
  constructor ({ id, owner, number, corporation = 0 }: FleetOptions) {
    this.id = id
    this.owner = owner
    this.corporation = corporation
    this.number = number
    /** 'idle', 'deploy', 'attack', 'intercept', 'guard', 'battle', 'home' (the aliens' going home). */
    this.state = 'idle'
    this.before = 'idle'
    this.ships = []
    /** At an asteroid (its slot), or null in space. */
    this.at = null
    this.x = 0
    this.y = 0
    /** The asteroid it makes for (its slot) and the one it came from. */
    this.destination = null
    this.home = null
    /** The fleet it chases or fights (its id). */
    this.enemy = null
    this.retreat = 100
    this.threshold = 0
    this.losses = 0
    this.guard = false
    this.ghost = false
    /** Seen by the player's sensors (an enemy fleet shown in space). */
    this.seen = false
  }

  get size (): number {
    return this.ships.length
  }

  /** The losses that make it retreat, taken as a fight begins: its ships times the retreat percentage. */
  steel (): void {
    this.threshold = Math.trunc(this.ships.length * this.retreat / 100)
    this.losses = 0
  }

  get beaten (): boolean {
    return this.retreat !== 100 && this.losses > this.threshold
  }

  save (): FleetSave {
    return Object.assign({}, this)
  }

  static load (saved: FleetSave): Fleet {
    const fleet = Object.assign(new Fleet({ id: saved.id, owner: saved.owner, number: saved.number }), saved)
    if (fleet.owner === 'player' && !fleet.corporation) fleet.corporation = 1
    return fleet
  }
}
