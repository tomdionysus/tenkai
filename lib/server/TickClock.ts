// The game's clock on the server: a tick every `tickTime` seconds, kept to the wall clock without drift, and
// measured. When the process falls behind (a long garbage collection, a slow tick, the machine asleep) it runs at
// most `catchUp` ticks at once and lets the rest go, so the game slows for a moment rather than spending seconds
// catching up while the clients wait (the spiral in which each late tick makes the next later).

import type { Logger } from './Logger.ts'

/** A timer, as `setTimeout` gives one. */
export type Timer = ReturnType<typeof setTimeout>

/** The timers a clock sets: the global ones, or a stand-in. */
export interface Timers {
  setTimeout (fn: () => void, ms: number): Timer
  clearTimeout (timer: Timer): void
}

/** What a clock has seen: ticks run, slow ones, ticks let go, and tick times in milliseconds. */
export interface ClockStats {
  ticks: number
  slow: number
  dropped: number
  lastMs: number
  averageMs: number
  worstMs: number
}

/** The options of a {@link TickClock}. */
export interface TickClockOptions {
  tickTime: number
  tick: () => void
  catchUp?: number
  slow?: number
  now?: () => number
  timers?: Timers
  log?: Logger | null
}

export class TickClock {
  declare tickMs: number
  declare tick: () => void
  declare catchUp: number
  declare slow: number
  declare now: () => number
  declare timers: Timers
  declare log: Logger | null
  declare timer: Timer | null
  /** When the next tick is due (by `now`). */
  declare due: number
  /** What the clock has seen: ticks run, slow ones, ticks let go, and tick times in milliseconds. */
  declare stats: ClockStats

  /**
   * @param options
   * @param options.tickTime Seconds a tick
   * @param options.tick Runs one tick
   * @param options.catchUp The most ticks run at once when behind (default 4)
   * @param options.slow Milliseconds over which a tick counts as slow (default half a tick)
   * @param options.now Milliseconds, monotonic (default performance.now)
   * @param options.timers `{ setTimeout, clearTimeout }` (default the global ones)
   * @param options.log For slow ticks and dropped ones (optional)
   */
  constructor ({ tickTime, tick, catchUp = 4, slow, now = () => performance.now(), timers = globalThis, log = null }: TickClockOptions) {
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

  get running (): boolean { return this.timer !== null }

  /** Ticks from now on, the first a tick from now. */
  start (): void {
    if (this.running) return
    this.due = this.now() + this.tickMs
    this.schedule()
  }

  stop (): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer)
    this.timer = null
  }

  schedule (): void {
    this.timer = this.timers.setTimeout(() => this.run(), Math.max(0, this.due - this.now()))
  }

  // The ticks due now (at most catchUp), then the next wake
  run (): void {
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
  measure (): void {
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
