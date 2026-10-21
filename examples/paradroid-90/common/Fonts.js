// The original's fonts, in the order of its list, found by name.

export class Fonts {
  /** @param {Font[]} list */
  constructor (list) {
    this.list = list
    this.byName = new Map(list.map((f) => [f.name, f]))
  }

  /** The font of a name. */
  of (name) {
    const f = this.byName.get(name)
    if (!f) throw new Error('no font named ' + name)
    return f
  }

  /** The font of a name, or null. */
  named (name) {
    return this.byName.get(name) || null
  }
}
