// The page's own state of what the player is doing on the map, owned in one place: the yard whose finished
// structure is being placed, the order (an action number) waiting for its target on the map, the structure type
// whose placing panel stays up while the yard's hint shows (and where it was put), and the box being dragged round
// units. The sidebar, the cursor and the marks ask this; the map's clicks change it.

/** A point on the map's cells. */
export interface Cell {
  x: number
  y: number
}

/** Where a structure was put: its cell and size. */
export interface PlacedAt {
  cell: Cell
  size: number[]
}

/** A box being dragged: its corners on the screen. */
export interface DragBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export class Interaction {
  /** The yard whose finished structure is being placed (its id), or null */
  declare placing: number | null
  /** The order (an action number) waiting for its target on the map, or null */
  declare targeting: number | null
  /** The structure type whose placing panel stays up while the yard's hint shows, or null */
  declare held: number | null
  /** Where the structure was put, { cell, size }, shown under the yard's hint */
  declare placedAt: PlacedAt | null
  /** The box being dragged round units, { x0, y0, x1, y1 }, or null */
  declare box: DragBox | null

  constructor () {
    this.clear()
  }

  /** Everything let go (a new battle). */
  clear (): void {
    /** The yard whose finished structure is being placed (its id), or null */
    this.placing = null
    /** The order (an action number) waiting for its target on the map, or null */
    this.targeting = null
    /** The structure type whose placing panel stays up while the yard's hint shows, or null */
    this.held = null
    /** Where the structure was put, { cell, size }, shown under the yard's hint */
    this.placedAt = null
    /** The box being dragged round units, { x0, y0, x1, y1 }, or null */
    this.box = null
  }

  startPlacing (yard: number): void {
    this.placing = yard
  }

  stopPlacing (): void {
    this.placing = null
  }

  /** An order waits for its target on the map. */
  target (action: number): void {
    this.targeting = action
  }

  untarget (): void {
    this.targeting = null
  }

  /** A structure placed: its panel held up (its type) while the yard's hint shows. */
  hold (type: number): void {
    this.held = type
  }

  release (): void {
    this.held = null
  }

  /** Whether a press on the map may start a box (no order waits, nothing is being placed). */
  get idle (): boolean {
    return this.placing === null && this.targeting === null
  }

  static get PLACING () { return 'placing' }
  static get TARGETING () { return 'targeting' }
  static get SELECTING () { return 'selecting' }

  /** What a click on the map does: placing the structure, giving the order its target, or selecting. */
  get mode (): string {
    if (this.placing !== null) return Interaction.PLACING
    if (this.targeting !== null) return Interaction.TARGETING
    return Interaction.SELECTING
  }
}
