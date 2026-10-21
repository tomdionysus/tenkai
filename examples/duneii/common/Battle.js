// One battle on Arrakis: a scenario played out on its map. The place of the game, holding its agents in the order
// the original updates them: the game clock first, the landscape, the houses, the units, the structure loop and
// structures, then the rest (the house loop, the scenario's rules). Players' orders come in as commands each tick and go to the order book, which checks them against the
// house the player plays. While a player has the game paused (the factory window, a hint), orders are still taken
// but nothing moves, as the original stops its game timer.

import { Place } from '../../../index.js'

export class Battle extends Place {
  /**
   * @param {object} options
   * @param {Landscape} options.landscape
   * @param {Houses} options.houses
   * @param {Spice} options.spice
   * @param {Structures} options.structures
   * @param {Units} options.units
   * @param {object[]} options.agents Any more, ticked last (the scenario's rules)
   * @param {OrderBook} options.orders Applies the players' orders
   * @param {object} options.view Where the view starts and the playable area: { x, y, limits }
   * @param {GameClock} options.clock The original's game timer
   * @param {GameSpeed} options.speed The game speed setting
   * @param {Random} options.random The original's random generator, shared by everything
   * @param {string[]} options.strings DUNE.ENG's texts, for the messages
   * @param {object[]} options.loops Agents run before the structures (the structure loop)
   * @param {BuildLocation} options.location Where structures and units may go
   */
  constructor ({ landscape, houses, spice, structures, units, agents = [], orders, view, clock, speed, random, strings = [], loops = [], location }) {
    super({ name: 'arrakis', agents: [clock, landscape, houses, spice, units, ...loops, structures, ...agents] })
    this.clock = clock
    this.speed = speed
    this.random = random
    this.strings = strings
    this.location = location
    this.landscape = landscape
    this.houses = houses
    this.spice = spice
    this.structures = structures
    this.units = units
    this.orders = orders
    this.view = view
  }

  canPlace (house, type, tile) {
    return this.location.check(this, house, type, tile) !== 0
  }

  unitCanStand (tile) {
    return this.location.unitCanStand(this, tile)
  }

  tick (commands = []) {
    this.events = []
    for (const c of commands) {
      for (const order of c.actions || []) this.orders.apply(this, c.player, order)
    }
    this.clock.tick(this, commands)
    if (!this.clock.paused) {
      for (const agent of this.agents.slice()) if (agent !== this.clock) agent.tick(this, commands)
      this.ticks++
    }
    const events = this.events
    this.events = []
    return events
  }

  snapshot () {
    const out = { ticks: this.ticks, view: this.view, landscape: this.landscape.snapshot(), houses: this.houses.snapshot() }
    for (const agent of this.agents) {
      if (agent.key) out[agent.key] = agent.snapshot()
    }
    out.spice = this.spice.snapshot()
    out.speed = this.speed.snapshot()
    out.random = this.random.snapshot()
    // The next ids to give, which may be past the last unit's or structure's (one made and gone)
    out.nextIds = { units: this.units.next, structures: this.structures.next }
    return out
  }

  restore (s) {
    this.ticks = s.ticks
    this.landscape.restore(s.landscape)
    this.houses.restore(s.houses)
    this.spice.restore(s.spice)
    if (s.speed) this.speed.restore(s.speed)
    if (s.random) this.random.restore(s.random)
    for (const agent of this.agents) {
      if (agent.key && s[agent.key]) agent.restore(s[agent.key])
    }
    if (s.nextIds) {
      this.units.next = Math.max(this.units.next, s.nextIds.units)
      this.structures.next = Math.max(this.structures.next, s.nextIds.structures)
    }
  }
}
