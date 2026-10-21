// Pausing in play: Help pauses (once let go); while paused, Esc quits, and fire or Help (once let go) goes on. While
// paused the stick is still read, as the original reads it. The sound is faded nearly out for a pause, and back.

import type { Stick } from './Stick.ts'
import type { Sounds } from './Sounds.ts'

const HELP = 0x5f // the keys' codes, as the original's keyboard gives them
const ESC = 0x45
const PAUSE_VOLUME = 1
const FULL_VOLUME = 0xff
const VOLUME_STEP = 5

export class Pause {
  declare stick: Stick
  declare sounds: Sounds
  declare keys: () => Set<number>
  declare paused: boolean
  declare lettingGo: boolean
  declare set: boolean
  declare quit: boolean

  /**
   * @param options
   * @param options.stick
   * @param options.keys `()` the keys held now, a Set of codes
   * @param options.sounds the player's sound
   */
  constructor ({ stick, keys, sounds }: { stick: Stick, keys: () => Set<number>, sounds: Sounds }) {
    this.stick = stick
    this.sounds = sounds
    this.keys = keys
    this.paused = false
    this.lettingGo = false
    this.set = false
    /** Esc while paused: the game ends. */
    this.quit = false
  }

  /** The keys looked at, as each pass begins. */
  look (): void {
    const held = (code: number): boolean => this.keys().has(code)
    if (!this.paused) {
      if (!held(HELP)) return
      this.sounds.volume(PAUSE_VOLUME, VOLUME_STEP)
      this.lettingGo = true
      this.paused = true
      return
    }
    if (this.lettingGo) {
      if (held(HELP)) return
      this.lettingGo = false
      const was = this.set
      this.set = !was
      if (!was) return
      this.sounds.volume(FULL_VOLUME, VOLUME_STEP)
      this.paused = false
      return
    }
    if (held(ESC)) {
      this.quit = true
      this.paused = false
      this.set = false
      return
    }
    this.stick.read()
    if (this.stick.pressed || held(HELP)) this.lettingGo = true
  }
}
