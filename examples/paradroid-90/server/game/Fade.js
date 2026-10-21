// The screen's fade: a level from 0 (black) to 255 (full) that moves 16 a step toward its target when asked, the
// palette it fades, and the colour it fades toward (black, but for a flash's glare). The flow steps it while it waits
// on a fade; some screens' own things step it too.

const STEP = 0x10
const FULL = 0xff

export class Fade {
  /** @param {object} state where it stands (the start state's `fade`) */
  constructor (state = {}) {
    this.level = state.level || 0
    this.step = (((state.step || 0) << 16) >> 16)
    this.target = state.target || 0
    this.palette = state.palette || 0
    this.toward = 0
  }

  static get FULL () { return FULL }

  /** Whether it is still moving. */
  get moving () { return this.step !== 0 }

  /** From black up to full, in a palette. */
  in (palette) {
    this.level = 0
    this.step = STEP
    this.target = FULL
    this.palette = palette
    this.toward = 0
  }

  /** Down to black. */
  out () {
    this.step = -STEP
    this.target = 0
  }

  /** A palette shown at a level (toward black, or toward a colour), not fading. */
  show (palette, level, toward = 0) {
    this.palette = palette
    this.level = level
    this.toward = toward
  }

  /** One step toward the target; true when this step reached it. */
  on () {
    if (!this.step) return false
    let level = this.step + this.level
    if (this.step > 0 ? level >= this.target : level <= this.target) {
      level = this.target
      this.step = 0
    }
    this.level = level
    return this.step === 0
  }
}
