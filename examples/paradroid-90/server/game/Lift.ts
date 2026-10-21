// A lift: its lights cycle, and the droid in transfer mode on it (fire held with the stick still) takes it: the
// lift's stop for this deck and cell is found, the droid's place on the lift kept for arriving, and the droid leaves
// the deck for the lift's ride.

import { Fixture } from './Fixture.ts'
import type { WatchingKind } from './FurnitureMaker.ts'
import type { Turns } from './types.ts'

export class Lift extends Fixture {
  declare kind: WatchingKind

  touched (): void {
    const droid = this.deck.droidFor(this)
    if (droid) this.deck.takeLift(this, droid)
    this.watching = 0
    this.become(this.ridden())
  }

  // The pass it was taken, then watching again
  * ridden (): Turns {
    this.toScreen()
    yield
    this.watching = this.kind.watch
    yield * this.idle()
  }
}
