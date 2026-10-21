// An animation as the original plays it: a list of frames each held for a number of passes, with commands to start
// again, go on in another list, or stop. It is stepped at the end of each of its thing's turns; what the step did
// (nothing, a new frame, started again, jumped, stopped) is what some things wait on.

import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'

const NEW_FRAME = 4
const RESTARTED = 8
const JUMPED = 12
const STOPPED = 16
const HELD = -0x8000 // a stopped animation's wait: held (its sign bit), at nought besides
const SIGN = 0x8000

export class Frames {
  declare animations: Named<Animation> | null
  declare list: string
  declare at: number
  declare wait: number
  declare step: number
  declare result: number

  /**
   * @param options
   * @param options.animations the animation lists by name (see GameTables); or given at each step
   * @param options.list the list to play, by name
   */
  constructor ({ animations = null, list }: { animations?: Named<Animation> | null, list: string }) {
    this.animations = animations
    this.list = list
    this.at = 0
    this.wait = 0
    /** The frame shown: its step from the thing's frame base. */
    this.step = 0
    /** What the last step did. */
    this.result = 0
  }

  static get NEW_FRAME (): number { return NEW_FRAME }
  static get RESTARTED (): number { return RESTARTED }
  static get JUMPED (): number { return JUMPED }
  static get STOPPED (): number { return STOPPED }

  /** Held where it is (its wait's sign bit set), or let go again (cleared), as the original holds an animation. */
  hold (): void {
    if (this.wait >= 0) this.wait = Frames.signed16(this.wait ^ SIGN)
  }

  resume (): void {
    if (this.wait < 0) this.wait = Frames.signed16(this.wait ^ SIGN)
  }

  /** Running while something moves, held while it stands (the wait negated, as the original holds it so). */
  whileMoving (moving: boolean): void {
    if (moving ? this.wait < 0 : this.wait >= 0) this.wait = Frames.signed16(-this.wait)
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }

  /** Whether it has stopped. */
  get stopped (): boolean { return this.result >= STOPPED }

  /** The end of a turn: the frame's wait counted down, or the list read on to its next frame. */
  advance (animations: Named<Animation> | null = this.animations): number {
    this.result = this.next(animations)
    return this.result
  }

  next (animations: Named<Animation> | null): number {
    if (this.wait < 0) return 0
    if (this.wait > 0) {
      this.wait--
      return 0
    }
    let result = NEW_FRAME
    let at = this.at
    while (result < STOPPED) {
      // The lists are given (here or to the things) whenever an animation is stepped
      const entry = (animations as Named<Animation>).of(this.list).entry(at)
      if (entry.frame) {
        this.step = entry.step as number
        this.wait = entry.wait as number
        this.at = at + 1
        return result
      }
      at++
      if (entry.restart) {
        at = 0
        result = RESTARTED
      } else if (entry.jump !== undefined) {
        this.list = entry.jump
        at = 0
        result = JUMPED
      } else {
        // Held, its place left at the step's result read as a place in the list (the original's: two places a word)
        this.wait = HELD
        this.at = result >> 1
        result = STOPPED
      }
    }
    return result
  }
}
