// The game's server: runs a GameState for its players. Its clock is a TickClock and its connections a transport's
// (WebSocketServer under Node, LocalSocket in the checks), both given to it from outside (server/index.mjs).

import StateDiff from '../StateDiff.ts'
import type { ClientMessage, JoinMessage, ServerMessage } from '../GameClient.ts'
import type { Player } from '../GameState.ts'
import type { Command, Fields, GameEvent } from '../Place.ts'
import type { Logger } from './Logger.ts'

/**
 * The game a {@link GameServer} runs: a {@link GameState}, or anything with its surface. `View` is what a player
 * is sent of it, and `Snapshot` its state as plain data.
 */
export interface ServedGame<View = unknown, Snapshot = unknown> {
  ticks: number
  players: Player[]
  join (name: string, wish: unknown): Player | null
  leave (number: number): void
  player (number: number): Player | undefined
  tick (commands: Command[]): GameEvent[]
  act (player: Player, action: Fields): GameEvent[] | null | undefined
  view (player: Player): View
  viewOf (player: Player, snapshot: Snapshot): View
  snapshot (): Snapshot
  isFor (event: GameEvent, player: Player): boolean
  /** Each input as it arrives, for a game that latches presses between ticks (optional). */
  input? (player: Player, input: Fields): void
}

/** A command waiting for its tick. */
export interface PendingCommand {
  tick: number
  command: Fields
}

/**
 * One of a server's connections: how it sends to its client, its player once joined, the last view it was sent,
 * what its player holds, its commands waiting, the events it missed, and its allowance of actions.
 */
export interface GameConnection {
  send: (text: string) => boolean | void
  player: Player | null
  last: unknown
  input: Fields
  pending: PendingCommand[]
  missed: GameEvent[]
  allowance: number
  checked: number
}

/** The options of a {@link GameServer}. */
export interface GameServerOptions<State> {
  state: State
  log?: Logger | null
  maxPending?: number
  actsPerSecond?: number
  now?: () => number
}

/**
 * Runs a {@link GameState} for its players: takes each player's input, commands and actions, and sends every
 * player, after each tick (and each action), what changed in their view and the events meant for them. It uses no
 * DOM and has no clock of its own: `step()` runs one tick (a {@link TickClock} calls it, or a check).
 *
 * Every message is a JSON string, both ways:
 *
 * - client to server: `{ type: 'join', name, wish }`; `{ type: 'input', input }` (what the player holds: kept,
 *   and given to every tick until it changes; a state with `input(player, fields)` is also given each as it arrives); `{ type: 'command', tick, ...command }` (once, at the tick it names);
 *   `{ type: 'act', action }` (done at once, between ticks); `{ type: 'leave' }`
 * - server to client: `{ type: 'welcome', player, tick, state }`, `{ type: 'tick', tick, delta, events }` (after a
 *   tick, or an action: then `tick` has not moved on), `{ type: 'refused', reason }`
 *
 * Each tick the state is given one command per player: `{ player, ...input, actions: [the commands due] }`. A
 * command is due at the tick it names, or at the next tick run if that has passed.
 *
 * Hardened for a long-running process: a message that is not what the protocol says is dropped; each connection
 * may queue only so many commands and do only so many actions a second; an error in a tick or a message is logged
 * and the game goes on. A connection's `send(text)` may return false (its client is not keeping up): the tick's
 * message is not sent, and the next delta is made from the last view the client was sent, so it catches up; the
 * events it missed come with it (the latest 256 at most).
 *
 * @example
const server = new GameServer({ state, log })
const clock = new TickClock({ tickTime: 0.07, tick: () => server.step() })
clock.start()
 *
 * `State` is the game it runs, and `Message` the messages it takes from its clients.
 */
export class GameServer<State extends ServedGame = ServedGame, Message extends ClientMessage = ClientMessage> {
  declare state: State
  declare log: Logger | null
  declare maxPending: number
  declare actsPerSecond: number
  declare now: () => number
  declare connections: Set<GameConnection>

  /**
   * @param options
   * @param options.state The game
   * @param options.log Where errors and refusals are written (optional)
   * @param options.maxPending Commands a connection may have queued (default 64)
   * @param options.actsPerSecond Actions a connection may do a second, on average (default 30)
   * @param options.now Milliseconds (default Date.now), for the actions' rate
   */
  constructor ({ state, log = null, maxPending = 64, actsPerSecond = 30, now = Date.now }: GameServerOptions<State>) {
    this.state = state
    this.log = log
    this.maxPending = maxPending
    this.actsPerSecond = actsPerSecond
    this.now = now
    this.connections = new Set()
  }

  /**
   * A new connection: `send(text)` delivers a message to its client (false if it could not be sent now). Returns
   * the connection, to pass to `receive` and `disconnect`.
   * @param send
   */
  connect (send: (text: string) => boolean | void): GameConnection {
    const connection: GameConnection = { send, player: null, last: null, input: {}, pending: [], missed: [], allowance: this.actsPerSecond, checked: this.now() }
    this.connections.add(connection)
    return connection
  }

  /** A message from a connection's client: dropped unless it is one the protocol has. */
  receive (connection: GameConnection, text: string): void {
    if (!this.connections.has(connection)) return
    let message: Message
    try {
      message = JSON.parse(text)
    } catch (e) {
      return this.refuse('a message that is not JSON')
    }
    if (!message || typeof message !== 'object' || typeof message.type !== 'string') return this.refuse('a message without a type')
    try {
      this.handle(connection, message)
    } catch (e) {
      if (this.log) this.log.error(`a '${message.type}' message failed`, e)
    }
  }

  handle (connection: GameConnection, message: ClientMessage): boolean | void {
    if (message.type === 'join') return this.join(connection, message)
    if (!connection.player) return
    if (message.type === 'command') {
      if (connection.pending.length >= this.maxPending) return this.refuse('too many commands queued')
      const command: Fields = Object.assign({}, message)
      delete command.type
      delete command.tick
      const tick = Number.isFinite(message.tick) ? message.tick : 0
      connection.pending.push({ tick: Math.max(tick, this.state.ticks), command })
    } else if (message.type === 'input') {
      if (message.input && typeof message.input === 'object') {
        connection.input = Object.assign({}, message.input)
        // A state with `input` sees each message as it arrives: a press between two ticks latched, not lost
        if (typeof this.state.input === 'function') this.state.input(connection.player, connection.input)
      }
    } else if (message.type === 'act') {
      if (!message.action || typeof message.action !== 'object') return this.refuse('an action that is not an object')
      if (!this.allow(connection)) return this.refuse('too many actions')
      const events = this.state.act(connection.player, message.action) || []
      this.update(events)
    } else if (message.type === 'leave') this.leave(connection)
  }

  // A token bucket of actions: actsPerSecond a second, at most that many at once
  allow (connection: GameConnection): boolean {
    const now = this.now()
    connection.allowance = Math.min(this.actsPerSecond, connection.allowance + (now - connection.checked) / 1000 * this.actsPerSecond)
    connection.checked = now
    if (connection.allowance < 1) return false
    connection.allowance--
    return true
  }

  refuse (what: string): void {
    if (this.log) this.log.warn('dropped ' + what)
  }

  /** A connection gone: its player leaves. */
  disconnect (connection: GameConnection): void {
    if (!this.connections.has(connection)) return
    try {
      this.leave(connection)
    } catch (e) {
      if (this.log) this.log.error('a player leaving failed', e)
    }
    this.connections.delete(connection)
    connection.pending = []
  }

  join (connection: GameConnection, message: JoinMessage): boolean | void {
    if (connection.player) return
    const player = this.state.join(typeof message.name === 'string' ? message.name.slice(0, 32) : '', message.wish)
    if (!player) return this.send(connection, { type: 'refused', reason: 'full' })
    connection.player = player
    const view = this.state.view(player)
    if (this.send(connection, { type: 'welcome', player: Object.assign({}, player), tick: this.state.ticks, state: view })) connection.last = view
    if (this.log) this.log.info(`player ${player.number} joined (${this.state.players.length} playing)`)
  }

  leave (connection: GameConnection): void {
    if (!connection.player) return
    const number = connection.player.number
    connection.player = null
    connection.last = null
    connection.missed = []
    this.state.leave(number)
    if (this.log) this.log.info(`player ${number} left (${this.state.players.length} playing)`)
  }

  /** Sends a message; whether it was sent. */
  send (connection: GameConnection, message: ServerMessage): boolean {
    return connection.send(JSON.stringify(message)) !== false
  }

  /**
   * One tick: each player's input and the commands due, the state ticked, each player sent their delta and events.
   * An error in the tick is logged, and the game goes on at the next.
   */
  step (): GameEvent[] {
    const tick = this.state.ticks
    const commands: Command[] = []
    for (const c of this.connections) {
      if (!c.player) continue
      const due: PendingCommand[] = []
      const later: PendingCommand[] = []
      for (const p of c.pending) (p.tick <= tick ? due : later).push(p)
      c.pending = later
      commands.push(Object.assign({}, c.input, { player: c.player.number, actions: due.map((p) => p.command) }))
    }
    let events: GameEvent[]
    try {
      events = this.state.tick(commands)
    } catch (e) {
      if (this.log) this.log.error(`tick ${tick} failed`, e)
      return []
    }
    this.update(events)
    return events
  }

  /**
   * Each player sent what changed in their view since the last view they were sent, and the events meant for
   * them. The state's snapshot is made once and shared by every player's view.
   */
  update (events: GameEvent[]): void {
    let snapshot: unknown = null
    for (const c of this.connections) {
      if (!c.player) continue
      const player = this.state.player(c.player.number) || c.player
      if (!snapshot) snapshot = this.state.snapshot()
      const view = this.state.viewOf(player, snapshot)
      const delta = c.last ? StateDiff.diff(c.last, view) : { __value: view }
      const mine = c.missed.concat(events.filter((e) => this.state.isFor(e, player)))
      if (this.send(c, { type: 'tick', tick: this.state.ticks, delta, events: mine })) {
        c.last = view
        c.missed = []
      } else c.missed = mine.slice(-256)
    }
  }
}
