// The original's game timer (g_timerGame): 50 ticks a second, a frame each, stopped while the game is paused (the
// factory window, a hint). The server ticks at its own rate; each of its ticks the clock moves on to the game ticks
// that time covers, which the battle's loops then run through one by one, so their deadlines (every 7, 15, 60
// game ticks) fall exactly where the original's do. The first agent of the battle.

/** The options of a {@link GameClock}. */
export interface GameClockOptions {
  rate?: number
  perSecond?: number
}

/** A game clock as saved and sent. */
export interface GameClockSnapshot {
  timer: number
  running: number
  paused: boolean
}

export class GameClock {
  declare key: 'clock'
  declare rate: number
  declare perSecond: number
  /** Game ticks so far */
  declare timer: number
  /** Server ticks counted while running (the clock's own time) */
  declare running: number
  /** Why the game is paused, by player: a pause holds while any remain */
  declare pauses: Record<number, string>
  /** This server tick's game ticks: [first, last] inclusive, or null when none */
  declare span: [number, number] | null

  /**
   * @param options
   * @param options.rate Server ticks a second (20)
   * @param options.perSecond Game ticks a second (50, the original's)
   */
  constructor ({ rate = 20, perSecond = 50 }: GameClockOptions = {}) {
    this.key = 'clock'
    this.rate = rate
    this.perSecond = perSecond
    /** Game ticks so far */
    this.timer = 0
    /** Server ticks counted while running (the clock's own time) */
    this.running = 0
    /** Why the game is paused, by player: a pause holds while any remain */
    this.pauses = {}
    /** This server tick's game ticks: [first, last] inclusive, or null when none */
    this.span = null
  }

  get paused (): boolean {
    return Object.keys(this.pauses).length > 0
  }

  pause (player: number, why: string | null): void {
    if (why) this.pauses[player] = why
    else delete this.pauses[player]
  }

  tick (): void {
    this.span = null
    if (this.paused) return
    this.running++
    const to = Math.floor(this.running * this.perSecond / this.rate)
    if (to > this.timer) this.span = [this.timer + 1, to]
    this.timer = to
  }

  /** Each game tick this server tick covers, in order. */
  * ticks (): Generator<number> {
    if (!this.span) return
    for (let t = this.span[0]; t <= this.span[1]; t++) yield t
  }

  snapshot (): GameClockSnapshot {
    return { timer: this.timer, running: this.running, paused: this.paused }
  }

  restore (s: GameClockSnapshot): void {

    this.timer = s.timer
    this.running = s.running
  }
}
