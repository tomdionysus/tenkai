// What an alien race does with its colonies, as a set of choices the Aliens system asks of it each day: how a colony
// grows or dies, what it mines, which ships it can build, how it sends colony ships, how it attacks, what its alarm
// does, and the special warheads it has. This base holds what most races share; each race's class overrides its own.
// Building kinds are the race's numbers (80-119), as its rules file has them.

export class AlienRace {
  /**
   * @param {object} options
   * @param {Aliens} options.aliens The system, with its helpers (census, fleets, salvos, plans)
   * @param {object} options.data The race's tables (aliens.json)
   */
  constructor ({ aliens, data }) {
    this.aliens = aliens
    this.data = data
    this.p = data.parameters
  }

  get world () {
    return this.aliens.world
  }

  get random () {
    return this.aliens.world.random
  }

  count (asteroid, type) {
    return asteroid.colony.count(type)
  }

  has (asteroid, ...types) {
    return types.some((t) => asteroid.colony.count(t) > 0)
  }

  /** Whether the colony has power: one of the race's power buildings. */
  powered (asteroid) {
    return this.has(asteroid, 103, 81)
  }

  /** A day of growth: answers 'die' when the colony is lost. */
  grow (asteroid) {
    return null
  }

  mine (asteroid) {}

  /** Whether the colony may build ships at all. */
  shipyard (asteroid) {
    return this.powered(asteroid) && this.has(asteroid, 87)
  }

  /** How many ship slots: the ship construction factories, at most four. */
  slots (asteroid) {
    return Math.min(4, this.count(asteroid, 105))
  }

  colonyShip (asteroid) {}

  /** A colony at the edge of space or in danger: its ships go to another of the race's colonies. */
  edge (asteroid) {
    this.regroup(asteroid)
  }

  /** The colony's ships (but colony ships) form a fleet for a random other colony of the race's. */
  regroup (asteroid) {
    const others = this.aliens.colonies.filter((a) => a !== asteroid)
    if (!others.length) return
    const to = others[this.random.next(others.length)]
    const fleet = this.aliens.fleet(asteroid, 1, 65, 65, 70)
    if (!fleet) return
    this.aliens.space.fleets.depart(fleet)
    fleet.home = asteroid.slot
    fleet.destination = to.slot
    fleet.state = 'home'
    fleet.home = to.slot
  }

  attack (asteroid) {}

  /** The alarm on finding a player's asteroid. */
  alarm () {}

  /** A warhead of the race's own (answers whether it was): its missiles with that number do something else. */
  ownWarhead (target, warhead) {
    return false
  }

  /** Whether a player's missile at a colony is turned aside. */
  repels (asteroid) {
    return false
  }

  /** The anti-missile pods of a colony (the race's defence batteries). */
  pods (asteroid) {
    return this.count(asteroid, 83)
  }

  /** Every 16 days without the vital building, a plan to put it right. */
  plan (asteroid, number, every = 16) {
    if (this.world.clock.every(every)) asteroid.colony.nextPlan = number
  }

  /** Population change, dying below nought. */
  people (asteroid, change, most = Infinity, dieAtZero = false) {
    const c = asteroid.colony
    c.population = change > 0 ? Math.max(c.population, Math.min(most, c.population + change)) : c.population + change
    if (c.population < 0 || (dieAtZero && c.population <= 0)) return 'die'
    return null
  }

  /** A deposit eaten: a random one of a range, taking `amount`; a deposit that runs out tries another (up to 5). */
  eat (asteroid, from, to, amount) {
    for (let tries = 0; tries < 5; tries++) {
      const i = from + this.random.next(to - from + 1)
      if (asteroid.deposits[i] <= 0) continue
      asteroid.deposits[i] = Math.max(0, asteroid.deposits[i] - amount)
      return
    }
  }

  /** The crowding test: a colony full enough of buildings sends out colonists, by chance. */
  crowded (asteroid) {
    let occupied = 0
    let built = 0
    asteroid.surface.tiles.forEach((row, r) => row.forEach((t, c) => {
      if (!t) return
      occupied++
      if (asteroid.surface.buildings[r][c]) built++
    }))
    if (!occupied) return false
    const p = Math.trunc(100 * built / occupied) - 30
    return p >= 0 && this.random.next(100) <= 2 * p
  }
}
