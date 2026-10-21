// A touch light: a floor marker that lights under anything that touches it, for ten passes after the last touch.

import { Fixture } from './Fixture.ts'
import type { Turns } from './types.ts'

const LIT_PASSES = 10
const OFF_ABOVE = -128
const OFF_BELOW = 328

export class TouchLight extends Fixture {
  touched (): void {
    this.become(this.lit())
  }

  * lit (): Turns {
    this.hidden = false
    for (let i = 0; i < LIT_PASSES; i++) {
      this.toScreen()
      yield
    }
    for (;;) {
      if (this.screenY < OFF_ABOVE || this.screenY > OFF_BELOW) {
        this.notVisited()
        return
      }
      this.hidden = true
      this.toScreen()
      yield
    }
  }
}
