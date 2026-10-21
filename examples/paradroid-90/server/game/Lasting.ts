// A picture on a screen for so many passes (for good, unless given): a screen's decoration. It stands where it is
// put, or follows what made it at an offset (taking its frame step too, if asked); its look may be chosen in its
// first turn (`chosen`, which may also say it is not to be shown at all: it ends at once), an animation may begin
// after so many passes (`later`), and it may drift from so many passes on (`drift`).

import { Thing } from './Thing.ts'
import type { ClipBox } from '../../common/ClipBox.ts'
import type { Turns } from './types.ts'

/** A decoration's look. */
export interface LastingLook {
  draw?: number
  frameBase?: number
  step?: number
  depth?: number
  offset?: number
  clip?: ClipBox | null
}

/** The options of a {@link Lasting}. */
export interface LastingOptions {
  passes?: number
  look?: LastingLook
  x?: number
  y?: number
  follows?: Thing | null
  across?: number
  down?: number
  sameFrame?: boolean
  chosen?: ((lasting: Lasting) => boolean) | null
  later?: { passes: number, animation: string } | null
  drift?: { after: number, vx: number, vy: number } | null
}

export class Lasting extends Thing {
  declare passes: number
  declare follows: Thing | null
  declare across: number
  declare down: number
  declare sameFrame: boolean
  declare chosen: ((lasting: Lasting) => boolean) | null
  declare later: { passes: number, animation: string } | null
  declare drift: { after: number, vx: number, vy: number } | null

  /**
   * @param options
   * @param options.passes how many turns it takes (it ends in its last; Infinity: never)
   * @param options.look { draw, frameBase, step, depth, offset, clip }
   * @param options.x where it stands on the screen
   * @param options.y
   * @param options.follows what it follows (optional)
   * @param options.across how far from it
   * @param options.down
   * @param options.sameFrame whether it shows the frame step of what it follows
   * @param options.chosen `(lasting) => shown` at its first turn (optional)
   * @param options.later { passes, animation }: the animation (by name) begun after so many passes (optional)
   * @param options.drift { after, vx, vy }: moving by (vx, vy) (16.16) a pass after so many passes (optional)
   */
  constructor ({ passes = Infinity, look = {}, x = 0, y = 0, follows = null, across = 0, down = 0, sameFrame = false, chosen = null, later = null, drift = null }: LastingOptions = {}) {
    super({ x: x << 16, y: y << 16, depth: look.depth || 0 })
    this.passes = passes
    this.draw = look.draw || 0
    this.frameBase = look.frameBase || 0
    this.heldStep = look.step || 0
    this.offset = look.offset || 0
    this.clip = look.clip || null
    this.follows = follows
    this.across = across
    this.down = down
    this.sameFrame = sameFrame
    this.chosen = chosen
    this.later = later
    this.drift = drift
  }

  * life (): Turns {
    if (this.chosen && !this.chosen(this)) return
    for (let i = 1; i < this.passes; i++) {
      if (this.later && i === this.later.passes + 1) this.animate(this.later.animation)
      if (this.drift && i > this.drift.after) {
        this.x = (this.x + this.drift.vx) | 0
        this.y = (this.y + this.drift.vy) | 0
      }
      this.follow()
      yield
    }
  }

  // On what it follows
  follow (): void {
    const f = this.follows
    if (!f) return
    this.x = (f.x + (this.across << 16)) | 0
    this.y = (f.y + (this.down << 16)) | 0
    if (this.sameFrame) this.heldStep = f.frameStep
  }
}
