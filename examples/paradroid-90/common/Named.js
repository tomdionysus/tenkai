// Things exported from the original's data by name (the animation lists): asked for by name, as the game names them;
// a name with nothing exported is a mistake in the remake or the export.

export class Named {
  /**
   * @param {string} kind what is kept, for the mistake's message
   * @param {object} things { name: thing }
   */
  constructor (kind, things) {
    this.kind = kind
    this.things = new Map(Object.entries(things))
  }

  /** The thing by its name. */
  of (name) {
    const v = this.things.get(name)
    if (v === undefined) throw new Error(`no ${this.kind} exported named ${name}`)
    return v
  }
}
