// A door: closed, its overlays are its picture and its walls. A robot or the droid touching it opens it: it slides
// open over four passes, its overlays hidden so it stops nothing, and stays open while anything touches it; the pass
// after nothing does it closes over three passes and its overlays are laid again.

import { Fixture } from './Fixture.ts'
import type { Turns } from './types.ts'
import type { DoorKind } from './FurnitureMaker.ts'

const OPEN_PASSES = 4 // its opening picture's frames, a pass each
const CLOSE_PASSES = 3
const ANYTHING = 0xfff // what keeps it open: bodies, shots, the transfer probe
// Its pictures sliding open and shut, by its kind's code (across, down)
const SLIDES: Record<number, [string, string]> = { 0x4844: ['doorAcrossOpening', 'doorAcrossClosing'], 0x5644: ['doorDownOpening', 'doorDownClosing'] }
const OPEN_SOUND = 61
const CLOSE_SOUND = 62

export class Door extends Fixture {
  declare kind: DoorKind
  declare state?: 'open' | 'closed'

  // Touched by a body while closed: it opens (open, it watches for what keeps it open itself)
  touched (): void {
    if (this.closed) this.become(this.open())
  }

  get closed (): boolean { return this.state !== 'open' }

  * open (): Turns {
    this.state = 'open'
    this.hidden = false
    this.watching = 0
    this.deck.sound(this, OPEN_SOUND)
    this.animate(SLIDES[this.kind.code][0])
    this.hideOverlays()
    // The pass it opens and its picture's frames, then held while anything touches it
    for (let i = 0; i <= OPEN_PASSES; i++) {
      this.toScreen()
      yield
    }
    for (;;) {
      this.watching = ANYTHING
      this.toScreen()
      yield
      if (!(this.contacts & ANYTHING)) break
    }
    // Closing
    this.watching = 0
    this.deck.sound(this, CLOSE_SOUND)
    this.animate(SLIDES[this.kind.code][1])
    for (let i = 0; i < CLOSE_PASSES; i++) {
      this.toScreen()
      yield
    }
    this.state = 'closed'
    this.watching = this.kind.watch
    this.hidden = true
    this.lay()
    yield * this.idle()
  }
}
