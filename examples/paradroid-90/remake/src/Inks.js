// The original's inks, in the order of its list, found by the name the texts give.

export class Inks {
  /** @param {Ink[]} list */
  constructor (list) {
    this.list = list
  }

  /** The first ink of a name, or null. */
  named (name) {
    return this.list.find((k) => k.name === name) || null
  }
}
