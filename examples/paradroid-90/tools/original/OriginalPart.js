// What every reader of one concept off the original's memory shares (see OriginalState): the memory image and the
// names of its places.

export class OriginalPart {
  /**
   * @param {object} options
   * @param {Memory} options.memory a memory image of the original
   * @param {Names} options.names
   */
  constructor ({ memory, names }) {
    this.memory = memory
    this.names = names
  }

  at (name) { return this.names.at(name) }

  words (from, count) {
    const out = []
    for (let i = 0; i < count; i++) out.push(this.memory.word(from + i * 2))
    return out
  }
}
