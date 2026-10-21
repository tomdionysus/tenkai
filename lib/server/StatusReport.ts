// The server's /status page: how the game stands and how the server is doing, one line each, for a person or a
// monitor to read: the players and the tick, the clock's tick times and the ticks it let go, the connections, the
// memory and how long it has run.

export class StatusReport {
  /**
   * @param {object} parts
   * @param {GameState} parts.state The game
   * @param {TickClock} parts.clock Its clock
   * @param {WebSocketServer} parts.sockets The connections
   * @param {function} parts.memory `() => process.memoryUsage()` (or a stand-in)
   * @param {function} parts.uptime Seconds the process has run
   * @param {string} parts.title What the game is called on the first line (default 'the game')
   */
  constructor ({ state, clock, sockets, memory = () => process.memoryUsage(), uptime = () => process.uptime(), title = 'the game' }) {
    this.title = title
    this.state = state
    this.clock = clock
    this.sockets = sockets
    this.memory = memory
    this.uptime = uptime
  }

  /** The report, as text. */
  text () {
    const c = this.clock.stats
    const m = this.memory()
    const mb = (n) => (n / 1048576).toFixed(1)
    return [
      `${this.title}: ${this.state.players.length} player(s), tick ${this.state.ticks}`,
      `clock: ${c.ticks} ticks, ${c.averageMs.toFixed(2)} ms average, ${c.worstMs.toFixed(1)} ms worst, ${c.slow} slow, ${c.dropped} let go`,
      `connections: ${this.sockets.connections.size}`,
      `memory: ${mb(m.heapUsed)} MB heap, ${mb(m.rss)} MB resident`,
      `up: ${Math.floor(this.uptime())} s`
    ].join('\n') + '\n'
  }

  /** Answers a request with the report. */
  serve (req, res) {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
    res.end(this.text())
  }
}
