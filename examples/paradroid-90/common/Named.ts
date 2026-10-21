// Things exported from the original's data by name (the animation lists): asked for by name, as the game names them;
// a name with nothing exported is a mistake in the remake or the export.

export class Named<Thing> {
  declare kind: string
  declare things: Map<string, Thing>

  /**
   * @param kind what is kept, for the mistake's message
   * @param things { name: thing }
   */
  constructor (kind: string, things: Record<string, Thing>) {
    this.kind = kind
    this.things = new Map(Object.entries(things))
  }

  /** The thing by its name. */
  of (name: string): Thing {
    const v = this.things.get(name)
    if (v === undefined) throw new Error(`no ${this.kind} exported named ${name}`)
    return v
  }
}
