// The transfer game's timer: a marker that rises up the side of the screen while a side is chosen (70 passes, then
// the choosing ends, and it rises a step more), and falls a step every five passes through the contest (350 passes,
// the last 50 with a warning tick), then ends the contest.

import { Thing } from './Thing.ts'
import type { Sounds } from './Sounds.ts'
import type { Turns } from './types.ts'

const CHOOSING_STEPS = 35 // two passes each
const CONTEST_STEPS = 30 // ten passes each
const WARNING_STEPS = 5
const STEP = 2
const SPRITE = 4
const PICTURE = 0x134 // rising, its second frame; falling, its first
const X = 0x90
const Y = 0xbc
const TICK = 78 // its tick, on two channels in turn, and its warning
const WARNING = 79

export class TransferTimer extends Thing {
  declare up: () => void
  declare sounds: Sounds
  declare warning: boolean

  /**
   * @param options
   * @param options.up `()` when the choosing is over, and again when the contest is
   * @param options.sounds the player's sound
   */
  constructor ({ up, sounds }: { up: () => void, sounds: Sounds }) {
    super({ x: X << 16, y: Y << 16 })
    this.up = up
    this.sounds = sounds
    this.draw = SPRITE
    this.frameBase = PICTURE
    this.warning = false
  }

  * life (): Turns {
    this.holdFrame(1)
    for (let i = 0; i < CHOOSING_STEPS; i++) {
      this.sounds.sound(TICK, 2)
      this.rise(STEP)
      yield
      this.sounds.sound(TICK, 3)
      this.rise(STEP)
      yield
    }
    this.up()
    this.rise(STEP)
    this.holdFrame(0)
    for (let i = 0; i < CONTEST_STEPS + WARNING_STEPS; i++) {
      this.warning = i >= CONTEST_STEPS
      for (let half = 0; half < 2; half++) {
        this.sounds.sound(this.warning ? WARNING : TICK, 2 + half)
        this.rise(-STEP)
        yield * this.wait(5)
      }
    }
    this.up()
  }

  rise (by: number): void {
    this.py = this.py - by
  }
}
