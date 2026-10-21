// How a ship flies over an asteroid's surface, as the original's ships fly: from cell to cell of the staggered grid
// in eight directions, each cell crossed in a few small steps (four along a diagonal, eight across), so many steps
// each time the ship is seen to (by its speed). At each cell's centre it turns toward its waypoint: the aliens' small
// ships and the player's small ones only into a cell no tall scaffold stands on (else a turn to one side), the larger
// ones by a gradual turn. The aliens' small ships wander by a script of their own: two waypoints drawn at random, out
// past the rim and round to the other side, two more, out again; the destructors, terminators and the aliens' colony
// ships draw a new waypoint whenever they are seen to on every eighth day.

export class OrbitFlight {
  /**
   * @param {object} options
   * @param {World} options.world
   */
  constructor ({ world }) {
    this.world = world
  }

  get random () {
    return this.world.random
  }

  /** A small step's (column, row) change in each direction, 0 (up and right) clockwise to 7. */
  static get STEP () { return [[2, 1], [2, 0], [2, -1], [0, -1], [-2, -1], [-2, 0], [-2, 1], [0, 1]] }
  /** Where a step crosses into the next cell, in each direction. */
  static get BOUNDARY () { return [[12, 6], [16, 4], [12, 2], [8, 0], [4, 2], [0, 4], [4, 6], [8, 8]] }
  /** Where the ship is in the new cell once it crosses. */
  static get ENTRY () { return [[4, 2], [0, 4], [4, 6], [8, 8], [12, 6], [16, 4], [12, 2], [8, 0]] }
  /** The next cell (column, row change) in each direction, from an even row and from an odd one. */
  static get NEIGHBOUR () {
    return {
      even: [[0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1], [0, -2]],
      odd: [[1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1], [0, -2]]
    }
  }

  /** A large ship's gradual turn: its heading's row, the wanted direction's column. */
  static get TURN () {
    return [[0, 1, 1, 1, 1, 7, 7, 7], [0, 1, 2, 2, 2, 2, 0, 0], [1, 1, 2, 3, 3, 3, 3, 1], [2, 2, 2, 3, 4, 4, 4, 4],
      [5, 3, 3, 3, 4, 5, 5, 5], [6, 6, 4, 4, 4, 5, 6, 6], [7, 7, 7, 5, 5, 5, 6, 7], [0, 0, 0, 0, 6, 6, 6, 7]]
  }

  /**
   * The aliens' small ships' script: 'waypoint', 'fly', 'out' (past the rim, to a side), 'round' (to the other),
   * 'again' (back to the start: a step of its own).
   */
  static get WANDER () { return ['waypoint', 'fly', 'waypoint', 'fly', 'out', 'waypoint', 'fly', 'waypoint', 'fly', 'round', 'again'] }

  /**
   * The Empire's reinforcements' script: up and away past the rim into space, back to their colony ('travel', in
   * space), then out to a side, two waypoints, round to the other side, two more, out again, and again.
   */
  static get REINFORCEMENT () {
    return ['climb', 'away', 'travel', 'out', 'waypoint', 'fly', 'waypoint', 'fly', 'round', 'waypoint', 'fly', 'waypoint', 'fly', 'out', 'again']
  }

  /** Where the reinforcements' script goes on once they arrive over their colony. */
  static get ARRIVED () { return 3 }

  /** The ship's place within its cell at the cell's centre. */
  static get CENTRE () { return [8, 4] }

  /** The ships that turn gradually (deep-space ships and the aliens' colony and large ships). */
  static turnsGradually (code) {
    return (code >= 0x35 && code < 0x3a) || (code >= 0x40 && code < 0x44)
  }

  /** The ships whose script is the wandering one: the aliens' small ships and colony ships. */
  static wanders (ship) {
    return ship.owner === 'alien' && ship.code < 0x42
  }

  /** The ships that draw a new waypoint whenever seen to on every eighth day. */
  static restless (code) {
    return code === 0x35 || code === 0x36 || code === 0x40 || code === 0x41
  }

  /** A ship made over an asteroid starts its wandering at a cell's centre, heading where its picture turns. */
  start (ship) {
    ship.within = OrbitFlight.CENTRE.slice()
    ship.waypoint = null
    ship.script = 0
    ship.side = 3
  }

  /**
   * A ship arriving over an asteroid from space: put over a cell drawn at random, in front, at the cell's centre (the
   * transporters, battleships and the aliens' large ships come in their own way, drawing nothing).
   */
  arrive (ship) {
    if ([0x37, 0x38, 0x42, 0x43].includes(ship.code)) return
    const column = this.random.next(16)
    ship.cell = [this.random.next(32), column]
    ship.within = OrbitFlight.CENTRE.slice()
    // The cell drawn was its waypoint: the column is let go, the row kept (a flight out to a side keeps to it)
    ship.waypoint = null
    ship.keptRow = ship.cell[0]
    ship.side = 3
    if (ship.wanders) ship.script = OrbitFlight.ARRIVED
  }

  /**
   * Each time the ship is seen to over its asteroid: a step of its script. Answers 'away' when the ship leaves for
   * space (the reinforcements' way: their space flight brings them back).
   */
  wander (ship, asteroid) {
    if (!ship.within) this.start(ship)
    const verbs = ship.wanders ? OrbitFlight.REINFORCEMENT : OrbitFlight.WANDER
    let done = false
    switch (verbs[ship.script]) {
      case 'climb': case 'travel':
        done = true
        break
      case 'away': {
        const column = ship.cell[1]
        if (column === 0 || column === 16) {
          ship.cell = [ship.cell[0], 16 - column]
          ship.script++
          return 'away'
        }
        const row = this.row(ship)
        ship.waypoint = [row, column >= 8 ? 16 : 0]
        this.rise(ship)
        done = this.fly(ship, asteroid)
        break
      }
      case 'waypoint':
        this.waypoint(ship)
        done = true
        break
      case 'fly':
        if (!ship.waypoint) {
          done = true
          break
        }
        if (OrbitFlight.restless(ship.code)) {
          if ((this.world.clock.day & 7) === 0) this.waypoint(ship)
        } else this.rise(ship)
        done = this.fly(ship, asteroid)
        break
      case 'out': case 'round':
        done = this.edge(ship, asteroid, verbs[ship.script] === 'out' ? 1 : 3)
        break
      case 'again':
        ship.script = 0
        return null
    }
    if (done) ship.script++
    return null
  }

  /**
   * A ship climbing to fly off: rising first if it is low (off the ground, turning as it climbs; from the ground at
   * once where nobody watches); answers true once it is high enough (seen to once more when it gets there).
   */
  climb (ship, watched = true) {
    if (!watched && ship.altitude === 0) ship.altitude = OrbitFlight.CLIMBED
    if (ship.altitude < OrbitFlight.CLIMBED) {
      ship.altitude++
      ship.facing = (ship.facing + 1) & 7
      return false
    }
    ship.altitude = Math.min(ship.altitude, OrbitFlight.CRUISE)
    return true
  }

  /** The height a ship climbs to before it flies off, and the most it flies at. */
  static get CLIMBED () { return 26 }
  static get CRUISE () { return 50 }

  /** Higher as it flies, to its cruising height. */
  rise (ship) {
    if (ship.altitude !== OrbitFlight.CRUISE) ship.altitude++
  }

  /**
   * Landing, a step each time the ship is seen to: out to the side behind the asteroid, a landing place drawn, the
   * flight there (coming down to the height it climbs to), the descent (at once where nobody watches); answers true
   * once it is down or gives up (no place found, or a ship of the player's over the aliens' colony).
   */
  land (ship, asteroid, o, watched = true) {
    if (!ship.within) this.start(ship)
    switch (o.landing) {
      case undefined:
      case 'out':
        o.landing = 'out'
        if (this.edge(ship, asteroid, 1)) o.landing = 'pick'
        return false
      case 'pick': {
        const cell = this.landingCell(asteroid)
        if (!cell) return true
        ship.waypoint = cell
        o.landing = 'approach'
        return false
      }
      case 'approach':
        if (ship.altitude !== OrbitFlight.CLIMBED) ship.altitude--
        if (this.fly(ship, asteroid)) o.landing = 'descend'
        return false
      case 'descend':
        if (ship.owner === 'player' && asteroid.owner === 'alien') return true
        if (!watched) ship.altitude = 0
        if (ship.altitude > 0) {
          ship.altitude--
          ship.facing = (ship.facing + 1) & 7
          return false
        }
        ship.landed = true
        ship.height = 0
        return true
    }
    return true
  }

  /**
   * A place to land drawn, as the original draws one: a column, then a row, up to 100 times, until it is bare ground
   * with nothing on it or a landing pad standing; null if none came up.
   */
  landingCell (asteroid) {
    const s = asteroid.surface
    for (let i = 0; i < OrbitFlight.LANDING_TRIES; i++) {
      const column = this.random.next(16)
      const row = this.random.next(32)
      const id = s.buildings[row][column]
      if (!id) {
        if (s.isBare(row, column)) return [row, column]
        continue
      }
      const b = asteroid.colony && asteroid.colony.building(id)
      if (b && b.built && this.landingKinds.includes(b.type)) return [row, column]
    }
    return null
  }

  static get LANDING_TRIES () { return 100 }

  /**
   * The buildings a ship may land on: the player's landing pad, and the aliens' kind the original tests for (one past
   * their own landing pad: their turret).
   */
  get landingKinds () {
    return [this.world.catalogue.type('LANDING PAD'), OrbitFlight.ALIEN_KIND_LANDED_ON]
  }

  static get ALIEN_KIND_LANDED_ON () { return 107 }

  /** A ship leaving its asteroid for space, high enough: out to the nearer side; answers true once past the rim. */
  leave (ship, asteroid) {
    if (!ship.within) this.start(ship)
    const column = ship.cell[1]
    if (column === 0 || column === 16) {
      ship.cell = [ship.cell[0], 16 - column]
      return true
    }
    const row = this.row(ship)
    ship.waypoint = [row, column >= 8 ? 16 : 0]
    this.rise(ship)
    this.fly(ship, asteroid)
    return false
  }

  /** A waypoint drawn: a column, then a row. */
  waypoint (ship) {
    const column = this.random.next(16)
    ship.waypoint = [this.random.next(32), column]
  }

  /**
   * Out past the rim to the nearer side (or round to the other): flying sideways (toward a row it never reaches),
   * then, at the side, put at the other side behind (1) or in front of (3) the asteroid.
   */
  edge (ship, asteroid, side) {
    if (ship.side === side) return true
    const column = ship.cell[1]
    if (column === 0 || column === 16) {
      ship.cell = [ship.cell[0], 16 - column]
      ship.side = side
      return true
    }
    const row = this.row(ship)
    ship.waypoint = [row, column >= 8 ? 16 : 0]
    this.rise(ship)
    return this.fly(ship, asteroid)
  }

  /** The row a waypoint keeps once reached: none on the surface. */
  static get NOWHERE () { return 255 }

  /** The row the ship heads for: its waypoint's, or the one kept when it has none. */
  row (ship) {
    if (ship.waypoint) return ship.waypoint[0]
    return ship.keptRow === undefined ? OrbitFlight.NOWHERE : ship.keptRow
  }

  /** The direction from the ship's cell to its waypoint, or null when it is there. */
  direction (ship) {
    const [row, column] = ship.cell
    const [tr, tc] = ship.waypoint
    if (row === tr) {
      if (column === tc) return null
      return column < tc ? 1 : 5
    }
    if (column === tc) {
      if (row < tr) return 3
      if (row - tr !== 1) return 7
      return tr & 1 ? 0 : 6
    }
    if (column > tc) return row < tr ? 4 : 6
    return row < tr ? 2 : 0
  }

  /** The cell next to one in a direction. */
  next ([row, column], d) {
    const [dc, dr] = OrbitFlight.NEIGHBOUR[row & 1 ? 'odd' : 'even'][d]
    return [row + dr, column + dc]
  }

  /** Whether a ship may fly into a cell: not where a scaffold stands at its tallest (a building's last stage). */
  free (asteroid, [row, column]) {
    const s = asteroid.surface
    if (!s.inside(row, column)) return true
    const id = s.buildings[row][column]
    if (!id || !asteroid.colony) return true
    const b = asteroid.colony.building(id)
    if (!b || b.built) return true
    const kind = this.world.catalogue.building(b.type)
    return b.stage(kind ? kind.damagePictures || 0 : 0) < 3
  }

  /** The ship's steps for the time it is seen to; answers whether it reached its waypoint. */
  fly (ship, asteroid) {
    if (!ship.waypoint) return true
    const steps = ((ship.speed - 1) & 3) + 1
    for (let i = 0; i < steps; i++) {
      if (ship.within[0] === OrbitFlight.CENTRE[0] && ship.within[1] === OrbitFlight.CENTRE[1]) {
        const d = this.direction(ship)
        if (d === null) {
          ship.waypoint = null
          ship.keptRow = OrbitFlight.NOWHERE
          return true
        }
        if (OrbitFlight.turnsGradually(ship.code)) ship.facing = OrbitFlight.TURN[ship.facing][d]
        else if (this.free(asteroid, this.next(ship.cell, d))) ship.facing = d
        else {
          const left = (ship.facing + 7) & 7
          const right = (ship.facing + 1) & 7
          if (this.free(asteroid, this.next(ship.cell, left))) ship.facing = left
          else if (this.free(asteroid, this.next(ship.cell, right))) ship.facing = right
          else {
            ship.facing = right
            continue
          }
        }
      }
      this.step(ship)
    }
    return false
  }

  /** A small step in the ship's heading; crossing into the next cell (round the grid's edges to the other side). */
  step (ship) {
    const d = ship.facing
    const [dx, dy] = OrbitFlight.STEP[d]
    const within = [ship.within[0] + dx, ship.within[1] + dy]
    const [bx, by] = OrbitFlight.BOUNDARY[d]
    if (within[0] !== bx || within[1] !== by) {
      ship.within = within
      return
    }
    ship.within = OrbitFlight.ENTRY[d].slice()
    let [row, column] = this.next(ship.cell, d)
    const flip = () => { ship.side = ship.side === 1 ? 3 : 1 }
    if (column < 0) {
      column = 16
      flip()
    }
    if (column >= 17) {
      column = 0
      flip()
    }
    if (row < 0) {
      row = 32
      flip()
    }
    if (row >= 33) {
      row = 0
      flip()
    }
    ship.cell = [row, column]
  }
}
