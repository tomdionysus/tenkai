// A play's input, read by read, for the remake: the stick and fire for each time the game reads them (as the
// original's input routine is called), the keys pressed and let go as a read begins, and the checkpoints, where the
// game is looked at as that read begins, before its input, as the original is when stopped on its input routine.

const STICKS = { still: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], upleft: [-1, -1], upright: [1, -1], downleft: [-1, 1], downright: [1, 1] }

export class ScriptedStick {
  /**
   * @param {object} play a play (tools/checks/plays): `input` [[reads, x, y, fire], ...] from the first read (still
   *   once it ends), `keys` [[read, "down"|"up"|"tap", hexCode, frames], ...], `checkpoints` [read, ...]
   * @param {function} look `(read)` at each checkpoint
   */
  constructor (play, look) {
    this.input = []
    for (const [n, x, y, fire] of play.input) for (let i = 0; i < n; i++) this.input.push({ x, y, fire: !!fire })
    this.keyEvents = (play.keys || []).map(([read, how, code, frames]) => ({ read, how, code: parseInt(code, 16), frames }))
    this.checkpoints = new Set(play.checkpoints)
    this.look = look
    /** The keys held now (raw key codes), for the game's ticks. */
    this.keys = new Set()
    this.releases = []
    /** How many reads have been made. */
    this.reads = 0
  }

  /** The stick's name for an input, as the emulator takes it. */
  static stick ({ x, y }) {
    return Object.keys(STICKS).find((k) => STICKS[k][0] === x && STICKS[k][1] === y)
  }

  /** The input for a read (still once the play ends). */
  at (read) { return this.input[read] || { x: 0, y: 0, fire: false } }

  /** The key events as a read begins. */
  keysAt (read) { return this.keyEvents.filter((k) => k.read === read) }

  /** The last read the play needs. */
  get last () { return Math.max(...this.checkpoints) }

  read () {
    const n = this.reads++
    if (this.checkpoints.has(n)) this.look(n)
    for (const k of this.keysAt(n)) {
      if (k.how === 'up') this.keys.delete(k.code)
      else this.keys.add(k.code)
      // A tap is held that many frames (a tick is two)
      if (k.how === 'tap') this.releases.push({ code: k.code, ticks: Math.ceil(k.frames / 2) })
    }
    return this.at(n)
  }

  /** A tick has begun: tapped keys held long enough are let go. */
  tick () {
    for (const r of this.releases) if (r.ticks-- === 0) this.keys.delete(r.code)
  }
}
