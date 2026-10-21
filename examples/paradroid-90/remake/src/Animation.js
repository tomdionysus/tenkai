// An animation list: its entries in order, each a frame (the frame step, and how many passes it is held) or a command:
// start again, go on in another list (by its name), or stop. Read from the export (remake/data/tables.json), where
// the lists are named (remake/data/names.json keeps each name's place in the original).

export class Animation {
  /**
   * @param {object} values
   * @param {string} values.name the list's name
   * @param {object[]} values.entries { frame, step, wait }, { restart }, { jump: list name } or { stop }
   */
  constructor ({ name, entries }) {
    this.name = name
    this.entries = entries
  }

  /** Entry i. */
  entry (i) {
    const e = this.entries[i]
    if (!e) throw new Error(`no entry ${i} in the animation ${this.name}`)
    return e
  }
}
