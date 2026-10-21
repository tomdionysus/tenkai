// A connection to a GameServer in the same process with the WebSocket's surface, which the Node checks use to be
// several clients at once.

import type { GameConnection, GameServer } from './GameServer.ts'

/** The events of a {@link LocalSocket}, by type. */
export interface LocalSocketEventMap {
  open: { type: 'open' }
  message: { type: 'message', data: string }
  close: { type: 'close', code: number, reason: string, wasClean: boolean }
  error: { type: 'error' }
}

/** A type of a {@link LocalSocket}'s events. */
export type LocalSocketEventType = keyof LocalSocketEventMap

/** A listener for one type of a {@link LocalSocket}'s events. */
export type LocalSocketListener<K extends LocalSocketEventType> = (this: LocalSocket, event: LocalSocketEventMap[K]) => void

/** The names of a {@link LocalSocket}'s handlers: `onopen`, `onmessage`, `onclose` and `onerror`. */
export type LocalSocketHandlerName = `on${LocalSocketEventType}`

/** The options of a {@link LocalSocket}. */
export interface LocalSocketOptions {
  schedule?: (fn: () => void) => void
}

/**
 * A connection to a {@link GameServer} in the same page, with the browser `WebSocket`'s surface: `send(text)`,
 * `close()`, `readyState`, and the `open`, `message`, `close` and `error` events (as `onopen` and so on, or
 * `addEventListener`). A client written against it works unchanged with a real `WebSocket` to a server.
 *
 * Messages are strings both ways, so the client can never reach the server's objects, and they are delivered
 * later, never inside `send`, as on a network. `schedule` decides when: by default on a new task; a page that
 * must see each tick's message before it draws (a frame-exact test) can deliver at once with
 * `schedule: (fn) => fn()`.
 *
 * @example
const socket = new LocalSocket(server)
socket.onopen = () => socket.send(JSON.stringify({ type: 'join', name: 'Ann' }))
socket.onmessage = (e) => console.log(JSON.parse(e.data))
 */
export class LocalSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  declare server: GameServer
  declare schedule: (fn: () => void) => void
  declare readyState: number
  declare url: string
  declare protocol: string
  declare onopen: LocalSocketListener<'open'> | null
  declare onmessage: LocalSocketListener<'message'> | null
  declare onclose: LocalSocketListener<'close'> | null
  declare onerror: LocalSocketListener<'error'> | null
  declare listeners: { [K in LocalSocketEventType]: LocalSocketListener<K>[] }
  /** The socket's connection on the server. */
  declare connection: GameConnection

  /**
   * @param server
   * @param options
   * @param options.schedule `(fn) => void`: runs `fn` when a message is to be delivered (default: a
   *   new task)
   */
  constructor (server: GameServer, options: LocalSocketOptions = {}) {
    this.server = server
    this.schedule = options.schedule || LocalSocket.nextTask
    this.readyState = LocalSocket.CONNECTING
    this.url = 'local:'
    this.protocol = ''
    this.onopen = null
    this.onmessage = null
    this.onclose = null
    this.onerror = null
    this.listeners = { open: [], message: [], close: [], error: [] }
    this.connection = server.connect((text) => this.schedule(() => {
      if (this.readyState === LocalSocket.OPEN) this.dispatch('message', { type: 'message', data: text })
    }))
    this.schedule(() => {
      if (this.readyState !== LocalSocket.CONNECTING) return
      this.readyState = LocalSocket.OPEN
      this.dispatch('open', { type: 'open' })
    })
  }

  /** Sends a string to the server; as `WebSocket.send`, an error before the connection is open. */
  send (text: string): void {
    if (this.readyState === LocalSocket.CONNECTING) throw new Error('InvalidStateError: still connecting')
    if (this.readyState !== LocalSocket.OPEN) return
    const data = String(text)
    this.schedule(() => this.server.receive(this.connection, data))
  }

  /** Closes the connection: the server drops the player, and `close` follows. */
  close (code = 1000, reason = ''): void {
    if (this.readyState === LocalSocket.CLOSING || this.readyState === LocalSocket.CLOSED) return
    this.readyState = LocalSocket.CLOSING
    this.schedule(() => {
      this.server.disconnect(this.connection)
      this.readyState = LocalSocket.CLOSED
      this.dispatch('close', { type: 'close', code, reason, wasClean: true })
    })
  }

  addEventListener<K extends LocalSocketEventType> (type: K, fn: LocalSocketListener<K>): void {
    if (this.listeners[type]) this.listeners[type].push(fn)
  }

  removeEventListener<K extends LocalSocketEventType> (type: K, fn: LocalSocketListener<K>): void {
    const list = this.listeners[type]
    if (list && list.indexOf(fn) >= 0) list.splice(list.indexOf(fn), 1)
  }

  dispatch<K extends LocalSocketEventType> (type: K, event: LocalSocketEventMap[K]): void {
    // The handler named for the type: a listener for its events
    const handler = this[('on' + type) as LocalSocketHandlerName] as LocalSocketListener<K> | null
    if (handler) handler.call(this, event)
    for (const fn of this.listeners[type].slice()) fn.call(this, event)
  }

  /** Runs `fn` on a new task (a MessageChannel where there is one, else a timer). */
  static nextTask (fn: () => void): ReturnType<typeof setTimeout> | undefined {
    if (typeof MessageChannel === 'undefined') return setTimeout(fn, 0)
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      fn()
    }
    channel.port2.postMessage(0)
  }
}
