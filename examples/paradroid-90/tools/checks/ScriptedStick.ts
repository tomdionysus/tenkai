// A play's input, read by read, for the remake: the stick and fire for each time the game reads them (as the
// original's input routine is called), the keys pressed and let go as a read begins, and the checkpoints, where the
// game is looked at as that read begins, before its input, as the original is when stopped on its input routine.

import type { StickInput } from '../../server/game/Stick.ts'
import type { Play } from './types.ts'

/** A key event as a read begins: the read, how, the key's code, a tap's frames. */
interface KeyEvent {
  read: number
  how: 'down' | 'up' | 'tap'
  code: number
  frames: number | undefined
}

/** What a read gives: x, y and fire. */
type Held = Required<StickInput>

const STICKS: Record<string, [number, number]> = { still: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], upleft: [-1, -1], upright: [1, -1], downleft: [-1, 1], downright: [1, 1] }

export class ScriptedStick {
  declare input: Held[]
  declare keyEvents: KeyEvent[]
  declare checkpoints: Set<number>
  declare look: (read: number) => void
  declare keys: Set<number>
  declare releases: { code: number, ticks: number }[]
  declare reads: number

  /**
   * @param play a play (tools/checks/plays): `input` [[reads, x, y, fire], ...] from the first read (still
   *   once it ends), `keys` [[read, "down"|"up"|"tap", hexCode, frames], ...], `checkpoints` [read, ...]
   * @param look `(read)` at each checkpoint
   */
  constructor (play: Pick<Play, 'input' | 'keys' | 'checkpoints'>, look: (read: number) => void) {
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
  static stick ({ x, y }: StickInput): string | undefined {
    return Object.keys(STICKS).find((k) => STICKS[k][0] === x && STICKS[k][1] === y)
  }

  /** The input for a read (still once the play ends). */
  at (read: number): Held { return this.input[read] || { x: 0, y: 0, fire: false } }

  /** The key events as a read begins. */
  keysAt (read: number): KeyEvent[] { return this.keyEvents.filter((k) => k.read === read) }

  /** The last read the play needs. */
  get last (): number { return Math.max(...this.checkpoints) }

  read (): Held {
    const n = this.reads++
    if (this.checkpoints.has(n)) this.look(n)
    for (const k of this.keysAt(n)) {
      if (k.how === 'up') this.keys.delete(k.code)
      else this.keys.add(k.code)
      // A tap is held that many frames (a tick is two)
      if (k.how === 'tap') this.releases.push({ code: k.code, ticks: Math.ceil((k.frames as number) / 2) })
    }
    return this.at(n)
  }

  /** A tick has begun: tapped keys held long enough are let go. */
  tick (): void {
    for (const r of this.releases) if (r.ticks-- === 0) this.keys.delete(r.code)
  }
}
