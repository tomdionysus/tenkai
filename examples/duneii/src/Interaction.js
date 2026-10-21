// The page's own state of what the player is doing on the map, owned in one place (03j): the yard whose finished
// structure is being placed, the order (an action number) waiting for its target on the map, the structure type
// whose placing panel stays up while the yard's hint shows (and where it was put), and the box being dragged round
// units. The sidebar, the cursor and the marks ask this; the map's clicks change it.

export class Interaction {
  constructor () {
    this.clear()
  }

  /** Everything let go (a new battle). */
  clear () {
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

  startPlacing (yard) {
    this.placing = yard
  }

  stopPlacing () {
    this.placing = null
  }

  /** An order waits for its target on the map. */
  target (action) {
    this.targeting = action
  }

  untarget () {
    this.targeting = null
  }

  /** A structure placed: its panel held up (its type) while the yard's hint shows. */
  hold (type) {
    this.held = type
  }

  release () {
    this.held = null
  }

  /** Whether a press on the map may start a box (no order waits, nothing is being placed). */
  get idle () {
    return this.placing === null && this.targeting === null
  }

  static get PLACING () { return 'placing' }
  static get TARGETING () { return 'targeting' }
  static get SELECTING () { return 'selecting' }

  /** What a click on the map does: placing the structure, giving the order its target, or selecting. */
  get mode () {
    if (this.placing !== null) return Interaction.PLACING
    if (this.targeting !== null) return Interaction.TARGETING
    return Interaction.SELECTING
  }
}
