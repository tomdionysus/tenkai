// The radar's static as the original plays it when the radar goes on or off (the Amiga program's $11066; OpenDUNE's
// House_UpdateRadarState): STATIC.WSA's 21 frames in the radar's 64 x 64, a picture going out to a line and a dot.
// Going off it plays forwards, coming on backwards from black (the program counts from the frame count down to 0,
// so black shows twice), a frame every Delay(3), 3/50 of a second. The Amiga's sound 21 with it (twice going off).

export class RadarStatic {
  /**
   * @param {object} options
   * @param {IndexedSheet} options.frames STATIC.WSA's frames
   * @param {GameSounds} options.sounds
   */
  constructor ({ frames, sounds }) {
    this.frames = frames
    this.sounds = sounds
    this.order = null
    this.started = 0
  }

  static get SECONDS () { return 3 / 50 }
  static get SOUND () { return 21 }

  /** The radar gone on or off: the static starts, at a time in seconds. */
  start (on, now) {
    const count = this.frames.length
    this.order = []
    if (on) for (let f = count; f >= 0; f--) this.order.push(Math.min(f, count - 1))
    else for (let f = 0; f < count; f++) this.order.push(f)
    this.started = now
    this.sounds.play(RadarStatic.SOUND)
    if (!on) this.sounds.play(RadarStatic.SOUND)
  }

  /** Draws the frame due at a time over the radar; returns whether the static is still playing. */
  draw (surface, rect, now) {
    if (!this.order) return false
    const k = Math.floor((now - this.started) / RadarStatic.SECONDS)
    if (k >= this.order.length) {
      this.order = null
      return false
    }
    surface.blit(this.frames.get(this.order[k]), { dx: rect.x, dy: rect.y })
    return true
  }
}
