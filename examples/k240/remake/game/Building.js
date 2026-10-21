// A building on an asteroid's surface: its kind, the cells it stands on, its armour (hit points), and while it goes
// up the days left (the scaffold shows the stage). Turrets keep a countdown to their next shot; a construction yard
// its job.

export class Building {
  /**
   * @param {object} options
   * @param {number} options.id Unique in the game (the surface keeps it on the building's cells)
   * @param {number} options.type The kind (1-40 the player's, 80-119 the aliens')
   * @param {number[][]} options.cells [[row, column]...]
   * @param {number} options.armour
   * @param {number} options.days Days left to build; 0 for a building standing
   */
  constructor ({ id, type, cells, armour, days = 0 }) {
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

  get built () {
    return this.days === 0
  }

  /**
   * The scaffold's stage while it goes up: the quarter of the build time left (never past the kind's stages).
   * @param {number} stages The kind's scaffold stages
   */
  stage (stages) {
    if (this.built) return -1
    const quarter = this.buildDays >> 2
    let stage = 3
    if (this.days >= quarter) stage = 2
    if (this.days >= quarter * 2) stage = 1
    if (this.days >= quarter * 3) stage = 0
    return Math.min(stage, stages)
  }

  save () {
    return Object.assign({}, this)
  }

  static load (saved) {
    return Object.assign(new Building({ id: saved.id, type: saved.type, cells: saved.cells, armour: saved.armour }), saved)
  }
}
