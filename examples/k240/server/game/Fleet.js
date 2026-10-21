// A fleet: up to 65 ships moving as one through space under one order (deploy, attack, intercept, guard), with the
// losses that make it turn for home. Each corporation has eight, the aliens eight; a ghost fleet (the Swixarans'
// trick) has no ships at all.

export class Fleet {
  /**
   * @param {object} options
   * @param {number} options.id
   * @param {string} options.owner 'player' or 'alien'
   * @param {number} options.number 1-8 within its side (a corporation's own eight)
   * @param {number} options.corporation The corporation's seat (a player's fleet), else 0
   */
  constructor ({ id, owner, number, corporation = 0 }) {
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

  get size () {
    return this.ships.length
  }

  /** The losses that make it retreat, taken as a fight begins: its ships times the retreat percentage. */
  steel () {
    this.threshold = Math.trunc(this.ships.length * this.retreat / 100)
    this.losses = 0
  }

  get beaten () {
    return this.retreat !== 100 && this.losses > this.threshold
  }

  save () {
    return Object.assign({}, this)
  }

  static load (saved) {
    const fleet = Object.assign(new Fleet({ id: saved.id, owner: saved.owner, number: saved.number }), saved)
    if (fleet.owner === 'player' && !fleet.corporation) fleet.corporation = 1
    return fleet
  }
}
