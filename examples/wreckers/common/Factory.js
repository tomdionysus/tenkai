// The droid factory (notes/droids.md section 2): ten command ports, one per droid slot. A vacant port can
// commission any of the eight models (FIGHTER 4-6 need rank); the droid is built while the factory system is
// above 96, a step every 8 ticks, appears in its bay 16 steps before the end and reports for duty.
// The desk screen (game mode 4) is the original's, captured bare (tools/factoryscreen.py), with its texts,
// pictures and progress bar drawn over it as the original draws them.

export class Factory {
  /**
   * @param {object} data droids.json (build times)
   * @param {Droids} droids
   * @param {object} game { level() (the factory system), emit(name, data) }
   */
  constructor (data, droids, game) {
    this.build = data.build
    this.droids = droids
    this.game = game
    this.ticks = 0
  }

  /** Which models (1-8) an officer of `rank` may commission: FIGHTER 4-6 need ranks 2-4. Index 0 unused. */
  models (rank) {
    return [false, 1, 2, 3, 4, 5, 6, 7, 8].map((type) => type !== false && !(type >= 4 && type <= 6 && rank < type - 2))
  }

  /** Whether model `type` can be commissioned at a port by an officer of `rank`: the port vacant, the rank enough. */
  canCommission (port, type, rank) {
    const d = this.droids.droid(port)
    if (!d || d.model !== null || d.building) return false
    return this.models(rank)[type] === true
  }

  /** Commission model `type` at a vacant port for an officer of `rank`. Returns false if refused. */
  commission (port, type, rank) {
    if (!this.canCommission(port, type, rank)) return false
    const d = this.droids.droid(port)
    d.building = { type, counter: 7, target: this.build[type] }
    d.stats = [255, 255, 255]
    d.cause = 4
    return true
  }

  /** Every tick: with the factory above 96, each build steps every 8 ticks. */
  tick () {
    if ((++this.ticks & 7) || this.game.level() <= 0x60) return
    for (const d of this.droids.list) {
      const b = d.building
      if (!b) continue
      b.counter++
      if (b.counter === b.target - 16) {
        // In its bay at X 1002 on the lower deck, five bays along Y shared by two ports each
        const k = (10 - d.id) % 5
        Object.assign(d, { model: b.type, state: 7, zone: 21, e: 21, f: 21, x: 1002, y: 794 - 16 * k, z: 0 })
      } else if (b.counter === b.target) {
        d.building = null
        this.droids.setState(d, 0)
        // On screen it walks out of the bay (-X)
        if (d.record) this.droids.restart(d.record, 3)
        this.game.emit('message', { id: 3, param: d.id })
      }
    }
  }

  snapshot () {
    return { ticks: this.ticks }
  }

  restore (s) {
    this.ticks = s.ticks
  }
}
