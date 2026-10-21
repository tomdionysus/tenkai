// Real WebSockets for the game's server under Node, with no dependencies: the handshake on the HTTP server's
// upgrade path, each client then a WebSocketConnection (its frames, limits and backpressure) and one of the game
// server's connections; a heartbeat finds the clients that have gone without closing (a phone asleep, a network
// lost) and closes them, so their players leave and their officers are free.

import crypto from 'crypto'
import type { IncomingMessage, Server } from 'http'
import type { Socket } from 'net'
import type { GameConnection, GameServer } from './GameServer.ts'
import type { Logger } from './Logger.ts'
import type { WebSocketConnectionOptions } from './WebSocketConnection.ts'
import { WebSocketConnection } from './WebSocketConnection.ts'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

/**
 * Real WebSockets for a {@link GameServer}, under Node: each WebSocket client that connects to the HTTP server's
 * upgrade path becomes one of the game server's connections, its text messages the game's.
 *
 * @example
const web = http.createServer()
const sockets = new WebSocketServer({ http: web, server: gameServer, path: '/game' })
sockets.start()
web.listen(8053)
 */
/** Options for each {@link WebSocketConnection}: its limits. */
export type ConnectionLimits = Pick<WebSocketConnectionOptions, 'maxMessage' | 'highWater' | 'stuckFor'>

/** The options of a {@link WebSocketServer}. */
export interface WebSocketServerOptions {
  http: Server
  server: GameServer
  path?: string | null
  maxClients?: number
  heartbeat?: number
  silence?: number
  connection?: ConnectionLimits
  compress?: boolean
  log?: Logger | null
}

export class WebSocketServer {
  declare compress: boolean
  declare server: GameServer
  declare path: string | null
  declare maxClients: number
  declare heartbeat: number
  declare silence: number
  declare connectionOptions: ConnectionLimits
  declare log: Logger | null
  declare connections: Set<WebSocketConnection>
  declare timer: ReturnType<typeof setInterval> | null

  /**
   * @param options
   * @param options.http A Node `http.Server` (its `upgrade` requests are taken)
   * @param options.server The game server the connections join
   * @param options.path The path WebSocket requests ask for (default any)
   * @param options.maxClients The most connections at once (default 16)
   * @param options.heartbeat Milliseconds between pings (default 15000)
   * @param options.silence Milliseconds without a word from a client before it is closed (default 45000)
   * @param options.connection Options for each WebSocketConnection (maxMessage, highWater, stuckFor)
   * @param options.compress Agree to permessage-deflate when a client offers it (default true)
   * @param options.log For connections opened, closed and refused (optional)
   */
  constructor ({ http, server, path = null, maxClients = 16, heartbeat = 15000, silence = 45000, connection = {}, compress = true, log = null }: WebSocketServerOptions) {
    this.compress = compress
    this.server = server
    this.path = path
    this.maxClients = maxClients
    this.heartbeat = heartbeat
    this.silence = silence
    this.connectionOptions = connection
    this.log = log
    this.connections = new Set()
    this.timer = null
    // An HTTP server's upgraded socket is a net.Socket
    http.on('upgrade', (req, socket) => this.upgrade(req, socket as Socket))
  }

  /** Starts the heartbeat. */
  start (): void {
    if (this.timer) return
    this.timer = setInterval(() => this.beat(), this.heartbeat)
    this.timer.unref()
  }

  // Every client pinged; the silent ones closed
  beat (): void {
    for (const c of [...this.connections]) c.alive(this.silence)
  }

  upgrade (req: IncomingMessage, socket: Socket): void {
    socket.on('error', () => socket.destroy())
    const key = req.headers['sec-websocket-key']
    if (!key || req.headers.upgrade?.toLowerCase() !== 'websocket' || (this.path && req.url!.split('?')[0] !== this.path)) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
      return
    }
    if (this.connections.size >= this.maxClients) {
      if (this.log) this.log.warn('refused a connection: too many clients')
      socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n')
      return
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64')
    // permessage-deflate when the client offers it, each message compressed on its own (no context kept)
    const deflate = this.compress && /(^|,)\s*permessage-deflate\b/.test(req.headers['sec-websocket-extensions'] || '')
    const extension = deflate ? 'Sec-WebSocket-Extensions: permessage-deflate; server_no_context_takeover; client_no_context_takeover\r\n' : ''
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n' + extension + '\r\n')
    const address = req.socket.remoteAddress
    let game: GameConnection | null = null
    const connection = new WebSocketConnection(Object.assign({}, this.connectionOptions, {
      socket,
      deflate,
      onMessage: (text: string) => this.server.receive(game!, text),
      onClose: () => {
        this.connections.delete(connection)
        this.server.disconnect(game!)
        if (this.log) this.log.info(`connection from ${address} closed (${this.connections.size} open)`)
      }
    }))
    game = this.server.connect((text) => connection.send(text))
    this.connections.add(connection)
    if (this.log) this.log.info(`connection from ${address}${deflate ? ', compressed' : ''} (${this.connections.size} open)`)
  }

  /**
   * Closes every connection (going away): each client is told and its game ends. Settles once the closes are
   * written, or after `wait` milliseconds at most (default 1000).
   * @returns Settles when they are closed
   */
  close (wait = 1000): Promise<unknown> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const ends = [...this.connections].map((c) => new Promise((resolve) => {
      c.socket.once('close', resolve)
      c.close(1001)
    }))
    return Promise.race([Promise.all(ends), new Promise((resolve) => setTimeout(resolve, wait).unref())])
  }
}
