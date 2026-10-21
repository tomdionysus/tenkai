import StateDiff from './StateDiff.ts'
import type { Patch } from './StateDiff.ts'
import type { Player } from './GameState.ts'
import type { Fields, GameEvent } from './Place.ts'

/** A client's first message: the player's name and what they ask for. */
export interface JoinMessage<Wish = unknown> {
  type: 'join'
  name: string
  wish?: Wish
}

/** What the player holds now, sent when it changes (with `seq` when the client numbers its inputs). */
export interface InputMessage<Input extends object = Fields> {
  type: 'input'
  input: Input
}

/** A command for the tick it names: the command's own fields beside `type` and `tick`. */
export type CommandMessage<Command extends object = Fields> = Command & {
  type: 'command'
  tick: number
}

/** An action, done by the server at once. */
export interface ActMessage<Action extends object = Fields> {
  type: 'act'
  action: Action
}

/** The player leaves. */
export interface LeaveMessage {
  type: 'leave'
}

/** A message from a client to the server. */
export type ClientMessage<Command extends object = Fields, Input extends object = Fields, Action extends object = Fields> =
  JoinMessage | InputMessage<Input> | CommandMessage<Command> | ActMessage<Action> | LeaveMessage

/** The server's answer to a join: the player, the tick, and the player's view of the state. */
export interface WelcomeMessage<State = unknown> {
  type: 'welcome'
  player: Player
  tick: number
  state: State
}

/** After a tick or an action: what changed in the player's view (none when nothing did), and their events. */
export interface TickMessage<State = unknown> {
  type: 'tick'
  tick: number
  delta?: Patch<State>
  events: GameEvent[]
}

/** The server's answer to a join it refuses (`full`). */
export interface RefusedMessage {
  type: 'refused'
  reason: string
}

/** A message from the server to a client. */
export type ServerMessage<State = unknown> = WelcomeMessage<State> | TickMessage<State> | RefusedMessage

/** What a socket's `close` event carries. */
export interface SocketCloseEvent {
  code: number
  reason: string
  wasClean: boolean
}

/** The events of a {@link ClientSocket}, by type. */
export interface SocketEventMap {
  open: unknown
  message: { data: string }
  close: SocketCloseEvent
  error: unknown
}

/** The surface of the browser `WebSocket` a client is written against: a `WebSocket`, or anything with it. */
export interface ClientSocket {
  readonly readyState: number
  send (text: string): void
  addEventListener<K extends keyof SocketEventMap> (type: K, listener: (event: SocketEventMap[K]) => void): void
}

/**
 * A client's callbacks that are given the client. They are methods, so a client of a game's own state and
 * commands is still a `GameClient`, and its callbacks are those of one.
 */
export interface GameClientCallbacks<Client> {
  onWelcome (client: Client): void
  onTick (client: Client, events: GameEvent[]): void
}

/** The options of a {@link GameClient}. */
export interface GameClientOptions<Client> {
  socket?: ClientSocket | null
  name?: string
  wish?: unknown
  tickTime?: number
  now?: () => number
  onWelcome?: GameClientCallbacks<Client>['onWelcome'] | null
  onTick?: GameClientCallbacks<Client>['onTick'] | null
  onEvent?: ((event: GameEvent) => void) | null
  onClose?: ((event: SocketCloseEvent) => void) | null
  sequence?: boolean
}

/**
 * The client side of a game run by a server (the game's own, outside Tenkai: Tenkai is a client-side framework):
 * it joins through a socket, sends its player's commands, and keeps the last two states it was sent, so the game
 * can draw between them. It is written against the browser `WebSocket`'s surface only, so it takes a real
 * `WebSocket` or anything with its surface. The protocol is JSON: `join`, `input`, `command`, `act` and `leave`
 * out; `welcome`, `tick` (a {@link StateDiff} patch and events) and `refused` in.
 *
 * @example
const client = new GameClient({ socket: new WebSocket('ws://host:8053/game'), name: 'Ann', wish: 'red' })
client.onEvent = (event) => sound.play(event.data)
// each frame:
client.command({ stick: 'up' })
draw(client.previous, client.state)
 *
 * `State` is the player's view of the game's state, as the server sends it; `Command`, `Input` and `Action` are the
 * fields of the commands, inputs and actions it sends.
 */
class GameClient<State = unknown, Command extends object = Fields, Input extends object = Fields, Action extends object = Fields> {
  declare socket: ClientSocket | null
  declare name: string
  declare wish: unknown
  /** The player, once welcomed: `{ number, name, place }`. */
  declare player: Player | null
  /** The last state sent, and the one before it. */
  declare state: State | null
  declare previous: State | null
  /** The tick the state is at. */
  declare tick: number
  declare tickTime: number
  declare now: () => number
  /** When the last new tick arrived (by `now`). */
  declare tickedAt: number
  /** Why the server refused, if it did. */
  declare refused: string | null
  declare onWelcome: GameClientCallbacks<this>['onWelcome'] | null
  declare onTick: GameClientCallbacks<this>['onTick'] | null
  declare onEvent: ((event: GameEvent) => void) | null
  declare onClose: ((event: SocketCloseEvent) => void) | null
  /** Whether each change of input is numbered (`seq`), for a server that says which it has taken. */
  declare sequence: boolean
  declare inputSeq: number
  /** The last input sent, as JSON. */
  declare lastInput?: string

  /**
   * @param options
   * @param options.socket A `WebSocket`, or anything with its surface (optional: a client made before
   *   its socket exists has no state and sends nothing until {@link GameClient#connect})
   * @param options.name The player's name
   * @param options.wish What the player asks for on joining (a character, a team)
   * @param options.tickTime Seconds a server tick lasts, for {@link GameClient#fraction} (optional)
   * @param options.now The time in milliseconds (default `performance.now`, else `Date.now`)
   * @param options.onWelcome `(client)` once welcomed (optional, or set the field)
   * @param options.onTick `(client, events)` after each tick (optional)
   * @param options.onEvent `(event)` for each event (optional)
   * @param options.onClose `(event)` when the socket closes (optional)
   */
  constructor (options: GameClientOptions<GameClient<State, Command, Input, Action>> = {}) {
    this.socket = null
    this.name = options.name || ''
    this.wish = options.wish
    /** The player, once welcomed: `{ number, name, place }`. */
    this.player = null
    /** The last state sent, and the one before it. */
    this.state = null
    this.previous = null
    /** The tick the state is at. */
    this.tick = 0
    this.tickTime = options.tickTime || 0
    this.now = options.now || (typeof performance !== 'undefined' ? () => performance.now() : () => Date.now())
    /** When the last new tick arrived (by `now`). */
    this.tickedAt = this.now()
    /** Why the server refused, if it did. */
    this.refused = null
    this.onWelcome = options.onWelcome || null
    this.onTick = options.onTick || null
    this.onEvent = options.onEvent || null
    this.onClose = options.onClose || null
    /** Whether each change of input is numbered (`seq`), for a server that says which it has taken. */
    this.sequence = !!options.sequence
    this.inputSeq = 0
    if (options.socket) this.connect(options.socket)
  }

  /**
   * The socket to the server, joined through as soon as it is open: for a client made before the page has found
   * its server, so the parts that read its state and send its commands can be built first.
   * @param socket A `WebSocket`, or anything with its surface
   */
  connect (socket: ClientSocket): void {
    this.socket = socket
    socket.addEventListener('message', (e) => this.receive(e.data))
    socket.addEventListener('close', (e) => {
      if (this.onClose) this.onClose(e)
    })
    // Joining last: a socket that delivers at once may answer before this returns
    const join = () => this.send({ type: 'join', name: this.name, wish: this.wish })
    if (socket.readyState === 1) join()
    else socket.addEventListener('open', join)
  }

  /** Whether a socket is connected (joined or not yet). */
  get connected (): boolean {
    return this.socket !== null
  }

  receive (text: string): void {
    const message: ServerMessage<State> = JSON.parse(text)
    if (message.type === 'welcome') {
      this.player = message.player
      this.state = message.state
      this.previous = message.state
      this.tick = message.tick
      this.tickedAt = this.now()
      if (this.onWelcome) this.onWelcome(this)
    } else if (message.type === 'tick') {
      // A message at the same tick (after an action) changes the state but starts no new tick
      if (message.tick !== this.tick) this.tickedAt = this.now()
      this.previous = this.state
      this.state = StateDiff.apply(this.state, message.delta)
      this.tick = message.tick
      if (this.onEvent) for (const e of message.events) this.onEvent(e)
      if (this.onTick) this.onTick(this, message.events)
    } else if (message.type === 'refused') {
      this.refused = message.reason
    }
  }

  /**
   * How far the game is into the next tick, 0 to 1, by the time since the last tick arrived: the fraction of the
   * way to draw things from their places at the tick before to their places now (see {@link Trails}). 1 without a
   * `tickTime`.
   */
  fraction (): number {
    if (!this.tickTime) return 1
    return Math.max(0, Math.min(1, (this.now() - this.tickedAt) / 1000 / this.tickTime))
  }

  /** Sends a command for the next tick, once: any plain fields (an order, a choice). */
  command (fields: Command): void {
    if (!this.player) return
    this.send(Object.assign({}, fields, { type: 'command' as const, tick: this.tick }))
  }

  /** What the player holds now (a stick, a fire button): sent when it changes; the server gives it to every tick. */
  input (fields: Input): void {
    if (!this.player) return
    const text = JSON.stringify(fields)
    if (text === this.lastInput) return
    this.lastInput = text
    if (this.sequence) fields = Object.assign({}, fields, { seq: ++this.inputSeq })
    this.send({ type: 'input', input: fields })
  }

  /** An action, done by the server at once (between ticks); the new state follows as a tick message. */
  act (action: Action): void {
    if (!this.player) return
    this.send({ type: 'act', action })
  }

  /** Leaves the game (the socket stays open). */
  leave (): void {
    this.send({ type: 'leave' })
    this.player = null
  }

  send (message: ClientMessage<Command, Input, Action>): void {
    if (this.socket && this.socket.readyState === 1) this.socket.send(JSON.stringify(message))
  }
}

export default GameClient
