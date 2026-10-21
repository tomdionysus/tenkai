// A deck's own thing: each pass it takes in the robots and furniture made for the deck (they take their turns after
// it, from the pass they are taken in).

import { Thing } from './Thing.js'

export class DeckKeeper extends Thing {
  /**
   * @param {object} options
   * @param {Things} options.things the deck's things
   */
  constructor ({ things }) {
    super()
    this.things = things
  }

  * life () {
    for (;;) {
      this.things.adopt(this)
      yield
    }
  }
}
