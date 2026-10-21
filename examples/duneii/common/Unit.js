// One unit: what it is, whose it is, where it is (in 256ths of a tile), which way it and its turret face (0-255,
// 0 north, clockwise, as the original), its hit points, and what it is doing: its action (the original's action
// numbers), its target, its route, its harvest load. Plain state; Units moves it and UnitOrders decides it.

export class Unit {
  constructor ({ id, type, house, x, y, facing = 0, hp, action = 3 }) {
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

  get tile () {
    return ((this.y >> 8) << 6) | (this.x >> 8)
  }

  /** Everything about it, for saving and sending (every field it has, so none is forgotten), and its tile. */
  snapshot () {
    const out = {}
    for (const k of Object.keys(this)) {
      const v = this[k]
      if (Array.isArray(v)) out[k] = v.slice()
      else if (v && typeof v === 'object') out[k] = Object.assign({}, v)
      else out[k] = v
    }
    out.tile = this.tile
    return out
  }

  static from (s) {
    const { tile, route, ...rest } = s
    const u = new Unit(rest)
    Object.assign(u, rest)
    u.route = route.slice()
    return u
  }
}
