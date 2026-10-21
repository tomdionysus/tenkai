import type { Player } from './GameState.ts'

/** Plain named fields, as a command, an input or an action carries. */
export type Fields = Record<string, unknown>

/** A command for a tick: the player's number and the command's own fields. */
export interface Command {
  player: number
  [field: string]: unknown
}

/** Who an event is for: one player, or everyone in one place. */
export interface EventAddress {
  player?: number
  place?: number
}

/**
 * Something that happened, reported by an agent (`{ name, data, to }`) and marked by the {@link GameState} with
 * its place. Without `to` it is for everyone in its place (or everyone, with `everywhere`, or with no place).
 */
export interface GameEvent {
  name: string
  data?: unknown
  to?: EventAddress
  place?: number
  everywhere?: boolean
}

/** One of a place's agents: ticked with the place and its commands, and saved and sent by its snapshot. */
export interface Agent {
  tick (place: Place, commands: Command[]): void
  snapshot? (): unknown
  restore? (snapshot: unknown): void
}

/** A place's state as plain data: its name, its tick count and each agent's snapshot (null for none). */
export interface PlaceSnapshot {
  name: string
  ticks: number
  agents: unknown[]
}

/** The options of a {@link Place}. */
export interface PlaceOptions {
  name?: string
  agents?: Agent[]
}

/**
 * A place in a game: one level, room, map or station, with its own agents, ticked together in a fixed order.
 * A game's state ({@link GameState}) holds one or more places and ticks them all.
 *
 * An agent is any object with `tick(place, commands)`, and, to be saved and sent, `snapshot()` and
 * `restore(snapshot)`. Agents report what happened with `place.emit(event)`; a tick returns those events.
 * A place knows nothing of players or of other places; it is logic only (no canvas, no document), so it runs
 * the same in a spec, a Worker or a server as in the page.
 *
 * @example
const place = new Place({ name: 'deck', agents: [doors, aliens, lifts] })
const events = place.tick([{ player: 1, stick: 'up' }])
 */
export class Place {
  declare name: string
  declare agents: Agent[]
  declare events: GameEvent[]
  /** Ticks run. */
  declare ticks: number

  /**
   * @param options
   * @param options.name The place's name (optional)
   * @param options.agents The agents, in the order they are ticked
   */
  constructor (options: PlaceOptions = {}) {
    this.name = options.name || ''
    this.agents = (options.agents || []).slice()
    this.events = []
    /** Ticks run. */
    this.ticks = 0
  }

  /** Adds an agent, ticked after those already here. */
  add<A extends Agent> (agent: A): A {
    this.agents.push(agent)
    return agent
  }

  /** Removes an agent. */
  remove (agent: Agent): void {
    const i = this.agents.indexOf(agent)
    if (i >= 0) this.agents.splice(i, 1)
  }

  /** Reports an event from an agent: `{ name, data, to }` (to: omitted for everyone here, or `{ player }`). */
  emit (event: GameEvent): void {
    this.events.push(event)
  }

  /**
   * One tick: every agent's `tick(place, commands)` in order. Returns the events reported during it.
   * @param commands This tick's commands for this place
   */
  tick (commands: Command[] = []): GameEvent[] {
    this.events = []
    for (const agent of this.agents.slice()) agent.tick(this, commands)
    this.ticks++
    const events = this.events
    this.events = []
    return events
  }

  /** The place's state: its tick count and each agent's snapshot, in order. */
  snapshot (): PlaceSnapshot {
    return { name: this.name, ticks: this.ticks, agents: this.agents.map((a) => (a.snapshot ? a.snapshot() : null)) }
  }

  /** Puts the agents back as a snapshot of this place says (the same agents, in the same order). */
  restore (snapshot: PlaceSnapshot): void {
    this.ticks = snapshot.ticks
    snapshot.agents.forEach((s, i) => {
      if (s !== null && this.agents[i] && this.agents[i].restore) this.agents[i].restore(s)
    })
  }
}

export interface Place {
  /**
   * A player's action, done at once (between ticks), for a place that takes actions: the events it raised, if
   * any. A game's place adds it; {@link GameState#act} calls it.
   */
  act? (action: Fields, player: Player): GameEvent[] | null | void
}
