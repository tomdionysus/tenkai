// The game's clock on the server: a tick every `tickTime` seconds, kept to the wall clock without drift, and
// measured. When the process falls behind (a long garbage collection, a slow tick, the machine asleep) it runs at
// most `catchUp` ticks at once and lets the rest go, so the game slows for a moment rather than spending seconds
// catching up while the clients wait (the spiral in which each late tick makes the next later).

export class TickClock {
  /**
   * @param {object} options
   * @param {number} options.tickTime Seconds a tick
   * @param {function} options.tick Runs one tick
   * @param {number} options.catchUp The most ticks run at once when behind (default 4)
   * @param {number} options.slow Milliseconds over which a tick counts as slow (default half a tick)
   * @param {function} options.now Milliseconds, monotonic (default performance.now)
   * @param {object} options.timers `{ setTimeout, clearTimeout }` (default the global ones)
   * @param {Logger} options.log For slow ticks and dropped ones (optional)
   */
  constructor ({ tickTime, tick, catchUp = 4, slow, now = () => performance.now(), timers = globalThis, log = null }) {
    this.tickMs = tickTime * 1000
    this.tick = tick
    this.catchUp = catchUp
    this.slow = slow === undefined ? this.tickMs / 2 : slow
    this.now = now
    this.timers = timers
    this.log = log
    this.timer = null
    this.due = 0
    /** What the clock has seen: ticks run, slow ones, ticks let go, and tick times in milliseconds. */
    this.stats = { ticks: 0, slow: 0, dropped: 0, lastMs: 0, averageMs: 0, worstMs: 0 }
  }

  get running () { return this.timer !== null }

  /** Ticks from now on, the first a tick from now. */
  start () {
    if (this.running) return
    this.due = this.now() + this.tickMs
    this.schedule()
  }

  stop () {
    if (this.timer !== null) this.timers.clearTimeout(this.timer)
    this.timer = null
  }

  schedule () {
    this.timer = this.timers.setTimeout(() => this.run(), Math.max(0, this.due - this.now()))
  }

  // The ticks due now (at most catchUp), then the next wake
  run () {
    let n = 0
    while (this.now() >= this.due && n < this.catchUp) {
      this.measure()
      this.due += this.tickMs
      n++
    }
    const behind = Math.floor((this.now() - this.due) / this.tickMs)
    if (behind > 0) {
      this.stats.dropped += behind
      this.due += behind * this.tickMs
      if (this.log) this.log.warn(`clock behind: ${behind} tick(s) let go`)
    }
    if (this.timer !== null) this.schedule()
  }

  // One tick, timed
  measure () {
    const start = this.now()
    this.tick()
    const ms = this.now() - start
    const s = this.stats
    s.ticks++
    s.lastMs = ms
    s.averageMs = s.ticks === 1 ? ms : s.averageMs * 0.98 + ms * 0.02
    s.worstMs = Math.max(s.worstMs, ms)
    if (ms > this.slow) {
      s.slow++
      if (this.log) this.log.warn(`slow tick: ${ms.toFixed(1)} ms`)
    }
  }
}
