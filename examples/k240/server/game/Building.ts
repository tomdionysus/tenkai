// A building on an asteroid's surface: its kind, the cells it stands on, its armour (hit points), and while it goes
// up the days left (the scaffold shows the stage). Turrets keep a countdown to their next shot; a construction yard
// its job.

import type { Cell, ShipJob } from '../../common/types.ts'

/** The options of a {@link Building}. */
export interface BuildingOptions {
  id: number
  type: number
  cells: Cell[]
  armour: number
  days?: number
}

/** A building as saved: its fields. */
export interface BuildingSave {
  id: number
  type: number
  cells: Cell[]
  armour: number
  days: number
  buildDays: number
  countdown: number
  job: ShipJob | null
  uncounted?: boolean
}

export class Building {
  declare id: number
  declare type: number
  declare cells: Cell[]
  declare armour: number
  declare days: number
  declare buildDays: number
  /** Days to the next shot (turrets), or other daily countdown. */
  declare countdown: number
  /** A construction yard's job, or null. */
  declare job: ShipJob | null
  /** Of a kind with no build time (the aliens' nameless ones): standing at once, never counted as finished. */
  declare uncounted?: boolean

  /**
   * @param options
   * @param options.id Unique in the game (the surface keeps it on the building's cells)
   * @param options.type The kind (1-40 the player's, 80-119 the aliens')
   * @param options.cells [[row, column]...]
   * @param options.armour
   * @param options.days Days left to build; 0 for a building standing
   */
  constructor ({ id, type, cells, armour, days = 0 }: BuildingOptions) {
    this.id = id
    this.type = type
    this.cells = cells
    this.armour = armour
    this.days = days
    this.buildDays = days
    /** Days to the next shot (turrets), or other daily countdown. */
    this.countdown = 0
    /** A construction yard's job, or null. */
    this.job = null
  }

  get built (): boolean {
    return this.days === 0
  }

  /**
   * The scaffold's stage while it goes up: the quarter of the build time left (never past the kind's stages).
   * @param stages The kind's scaffold stages
   */
  stage (stages: number): number {
    if (this.built) return -1
    const quarter = this.buildDays >> 2
    let stage = 3
    if (this.days >= quarter) stage = 2
    if (this.days >= quarter * 2) stage = 1
    if (this.days >= quarter * 3) stage = 0
    return Math.min(stage, stages)
  }

  save (): BuildingSave {
    return Object.assign({}, this)
  }

  static load (saved: BuildingSave): Building {
    return Object.assign(new Building({ id: saved.id, type: saved.type, cells: saved.cells, armour: saved.armour }), saved)
  }
}
