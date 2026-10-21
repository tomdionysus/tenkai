// A deck's own thing: each pass it takes in the robots and furniture made for the deck (they take their turns after
// it, from the pass they are taken in).

import { Thing } from './Thing.ts'
import type { Things } from './Things.ts'
import type { Turns } from './types.ts'

export class DeckKeeper extends Thing {
  declare things: Things

  /**
   * @param options
   * @param options.things the deck's things
   */
  constructor ({ things }: { things: Things }) {
    super()
    this.things = things
  }

  * life (): Turns {
    for (;;) {
      this.things.adopt(this)
      yield
    }
  }
}
