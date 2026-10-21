// A ship, the player's or the aliens': its kind, armour and hardpoints, and where it is: over an asteroid (flying
// above its surface, at a cell, at a height), landed on a cell, or out in space at a point of the sector. A ship
// alone follows its orders, a list of steps; a ship of a fleet goes where the fleet goes. In a fight it fires all its
// hardpoints once a cycle.

export class Ship {
  /**
   * @param {object} options
   * @param {number} options.id
   * @param {string} options.owner 'player' (a corporation's) or 'alien'
   * @param {number} options.corporation The corporation's seat (a player's ship), else 0
   * @param {string} options.kind The kind's name (the aliens' ships by their code: 'ALIEN 60')
   * @param {number} options.code The object type it is drawn as
   * @param {number} options.armour
   * @param {number} options.speed
   * @param {Array} options.weapons Up to six fittings: names (the player's) or codes 0-15 (the aliens'), null empty
   */
  constructor ({ id, owner, kind, code, armour, speed = 1, weapons = [], corporation = 0 }) {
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

  get inSpace () {
    return this.at === null
  }

  save () {
    return Object.assign({}, this)
  }

  static load (saved) {
    const ship = Object.assign(new Ship({ id: saved.id, owner: saved.owner, kind: saved.kind, code: saved.code, armour: saved.armour }), saved)
    // Saved before the seats: the one player's ships are the first seat's
    if (ship.owner === 'player' && !ship.corporation) ship.corporation = 1
    return ship
  }
}
