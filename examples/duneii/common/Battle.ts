// One battle on Arrakis: a scenario played out on its map. The place of the game, holding its agents in the order
// the original updates them: the game clock first, the landscape, the houses, the units, the structure loop and
// structures, then the rest (the house loop, the scenario's rules). Players' orders come in as commands each tick and go to the order book, which checks them against the
// house the player plays. While a player has the game paused (the factory window, a hint), orders are still taken
// but nothing moves, as the original stops its game timer.

import { Place } from '../../../index.ts'
import type { BuildLocation } from './BuildLocation.ts'
import type { GameClock } from './GameClock.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { Houses } from './Houses.ts'
import type { Landscape } from './Landscape.ts'
import type { OrderBook } from './OrderBook.ts'
import type { Random } from './Random.ts'
import type { Spice } from './Spice.ts'
import type { Structures } from './Structures.ts'
import type { Teams } from './Teams.ts'
import type { Units } from './Units.ts'
import type { Warnings } from './Warnings.ts'
import type { AgentKey, BattleOrder, BattleSnapshot, BattleView, DuneCommand, DuneEvent } from './types.ts'

/** One of the battle's agents: ticked with it, and saved and sent under its key if it has one. */
export interface BattleAgent {
  key?: AgentKey
  tick (battle: Battle, commands: DuneCommand<BattleOrder>[]): void
  snapshot? (): unknown
  restore? (snapshot: unknown): void
}

/** The options of a {@link Battle}. */
export interface BattleOptions {
  landscape: Landscape
  houses: Houses
  spice: Spice
  structures: Structures
  units: Units
  agents?: BattleAgent[]
  orders: OrderBook
  view: BattleView
  clock: GameClock
  speed: GameSpeed
  random: Random
  strings?: string[]
  loops?: BattleAgent[]
  location: BuildLocation
}

/**
 * Tenkai's Place, with the battle's own agents, events, tick and snapshot in place of a place's plain ones: the
 * place keeps and ticks the agents it is given, whatever their snapshots are.
 */
const BattlePlace = Place as unknown as new (options: { name: string, agents: BattleAgent[] }) => Omit<Place, 'agents' | 'events' | 'emit' | 'add' | 'remove' | 'tick' | 'snapshot' | 'restore'>

export interface Battle {
  /** Reports an event from an agent. */
  emit (event: DuneEvent): void
}

export class Battle extends BattlePlace {
  declare agents: BattleAgent[]
  declare events: DuneEvent[]
  declare clock: GameClock
  declare speed: GameSpeed
  declare random: Random
  declare strings: string[]
  declare location: BuildLocation
  declare landscape: Landscape
  declare houses: Houses
  declare spice: Spice
  declare structures: Structures
  declare units: Units
  declare orders: OrderBook
  declare view: BattleView
  /** The scenario's teams and the houses' warnings (set by BattleBuilder) */
  declare teams: Teams
  declare warnings: Warnings

  /**
   * @param options
   * @param options.landscape
   * @param options.houses
   * @param options.spice
   * @param options.structures
   * @param options.units
   * @param options.agents Any more, ticked last (the scenario's rules)
   * @param options.orders Applies the players' orders
   * @param options.view Where the view starts and the playable area: { x, y, limits }
   * @param options.clock The original's game timer
   * @param options.speed The game speed setting
   * @param options.random The original's random generator, shared by everything
   * @param options.strings DUNE.ENG's texts, for the messages
   * @param options.loops Agents run before the structures (the structure loop)
   * @param options.location Where structures and units may go
   */
  constructor ({ landscape, houses, spice, structures, units, agents = [], orders, view, clock, speed, random, strings = [], loops = [], location }: BattleOptions) {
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

  canPlace (house: number, type: number, tile: number): boolean {
    return this.location.check(this, house, type, tile) !== 0
  }

  unitCanStand (tile: number): boolean {
    return this.location.unitCanStand(this, tile)
  }

  tick (commands: DuneCommand<BattleOrder>[] = []): DuneEvent[] {
    this.events = []
    for (const c of commands) {
      for (const order of c.actions || []) this.orders.apply(this, c.player, order)
    }
    this.clock.tick()
    if (!this.clock.paused) {
      for (const agent of this.agents.slice()) if (agent !== this.clock) agent.tick(this, commands)
      this.ticks++
    }
    const events = this.events
    this.events = []
    return events
  }

  snapshot (): BattleSnapshot {
    const out: Partial<BattleSnapshot> = { ticks: this.ticks, view: this.view, landscape: this.landscape.snapshot(), houses: this.houses.snapshot() }
    const keyed: Partial<Record<AgentKey, unknown>> = out
    for (const agent of this.agents) {
      if (agent.key && agent.snapshot) keyed[agent.key] = agent.snapshot()
    }
    out.spice = this.spice.snapshot()
    out.speed = this.speed.snapshot()
    out.random = this.random.snapshot()
    // The next ids to give, which may be past the last unit's or structure's (one made and gone)
    out.nextIds = { units: this.units.next, structures: this.structures.next }
    // Every key filled: the parts above and each agent's under its own
    return out as BattleSnapshot
  }

  restore (s: Partial<BattleSnapshot> & Pick<BattleSnapshot, 'ticks' | 'landscape' | 'houses' | 'spice'>): void {
    this.ticks = s.ticks
    this.landscape.restore(s.landscape)
    this.houses.restore(s.houses)
    this.spice.restore(s.spice)
    if (s.speed) this.speed.restore(s.speed)
    if (s.random) this.random.restore(s.random)
    for (const agent of this.agents) {
      if (agent.key && agent.restore && s[agent.key]) agent.restore(s[agent.key])
    }
    if (s.nextIds) {
      this.units.next = Math.max(this.units.next, s.nextIds.units)
      this.structures.next = Math.max(this.structures.next, s.nextIds.structures)
    }
  }
}
