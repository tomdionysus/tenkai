// The station's map as the station has changed it: the tiles its doors, lift doors and cryo pods have set over
// the exported map, by map index (row * 128 + column). This is the station's state; a client draws it. A client
// that listens is given every tile already set, then each change as it happens.

const WIDTH = 128

export class MapTiles {
  constructor () {
    // Map index -> tile
    this.tiles = {}
    this.listeners = []
  }

  /** A tile set at (col, row); listeners hear of it when it changes. */
  set (col, row, tile) {
    const i = row * WIDTH + col
    if (this.tiles[i] === tile) return
    this.tiles[i] = tile
    for (const fn of this.listeners) fn(col, row, tile)
  }

  /** `fn(col, row, tile)` for every tile set so far, then for each one set from now on. */
  listen (fn) {
    for (const [i, tile] of Object.entries(this.tiles)) fn(Number(i) % WIDTH, Math.floor(Number(i) / WIDTH), tile)
    this.listeners.push(fn)
  }

  snapshot () {
    return { tiles: Object.assign({}, this.tiles) }
  }

  /** Puts the tiles back as a snapshot says; listeners hear of those that changed. */
  restore (s) {
    for (const [i, tile] of Object.entries(s.tiles)) this.set(Number(i) % WIDTH, Math.floor(Number(i) / WIDTH), tile)
  }
}
