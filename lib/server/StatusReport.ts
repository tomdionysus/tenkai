// The server's /status page: how the game stands and how the server is doing, one line each, for a person or a
// monitor to read: the players and the tick, the clock's tick times and the ticks it let go, the connections, the
// memory and how long it has run.

import type { IncomingMessage, ServerResponse } from 'http'
import type { GameState } from '../GameState.ts'
import type { TickClock } from './TickClock.ts'
import type { WebSocketServer } from './WebSocketServer.ts'

/** The memory a process uses, as `process.memoryUsage()` gives it. */
export type MemoryUsage = Pick<NodeJS.MemoryUsage, 'heapUsed' | 'rss'>

/** What a {@link StatusReport} reports on. */
export interface StatusReportParts {
  state: Pick<GameState, 'players' | 'ticks'>
  clock: Pick<TickClock, 'stats'>
  sockets: Pick<WebSocketServer, 'connections'>
  memory?: () => MemoryUsage
  uptime?: () => number
  title?: string
}

export class StatusReport {
  declare title: string
  declare state: Pick<GameState, 'players' | 'ticks'>
  declare clock: Pick<TickClock, 'stats'>
  declare sockets: Pick<WebSocketServer, 'connections'>
  declare memory: () => MemoryUsage
  declare uptime: () => number

  /**
   * @param parts
   * @param parts.state The game
   * @param parts.clock Its clock
   * @param parts.sockets The connections
   * @param parts.memory `() => process.memoryUsage()` (or a stand-in)
   * @param parts.uptime Seconds the process has run
   * @param parts.title What the game is called on the first line (default 'the game')
   */
  constructor ({ state, clock, sockets, memory = () => process.memoryUsage(), uptime = () => process.uptime(), title = 'the game' }: StatusReportParts) {
    this.title = title
    this.state = state
    this.clock = clock
    this.sockets = sockets
    this.memory = memory
    this.uptime = uptime
  }

  /** The report, as text. */
  text (): string {
    const c = this.clock.stats
    const m = this.memory()
    const mb = (n: number) => (n / 1048576).toFixed(1)
    return [
      `${this.title}: ${this.state.players.length} player(s), tick ${this.state.ticks}`,
      `clock: ${c.ticks} ticks, ${c.averageMs.toFixed(2)} ms average, ${c.worstMs.toFixed(1)} ms worst, ${c.slow} slow, ${c.dropped} let go`,
      `connections: ${this.sockets.connections.size}`,
      `memory: ${mb(m.heapUsed)} MB heap, ${mb(m.rss)} MB resident`,
      `up: ${Math.floor(this.uptime())} s`
    ].join('\n') + '\n'
  }

  /** Answers a request with the report. */
  serve (req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
    res.end(this.text())
  }
}
