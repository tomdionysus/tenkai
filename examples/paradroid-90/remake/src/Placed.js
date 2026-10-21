// Things exported from the original's data, each known by its place there (a deck's waypoints, a ship's lift stops):
// asked for by place, as the game names them; a place with nothing exported is a mistake in the remake or the export.

export class Placed {
  /**
   * @param {string} kind what is kept, for the mistake's message
   * @param {Iterable} things [place, thing] pairs
   */
  constructor (kind, things) {
    this.kind = kind
    this.things = new Map(things)
  }

  /** The thing at a place. */
  of (place) {
    const v = this.things.get(place)
    if (v === undefined) throw new Error(`no ${this.kind} exported at ${place.toString(16)}`)
    return v
  }
}
