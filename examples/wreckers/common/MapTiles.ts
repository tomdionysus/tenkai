// The station's map as the station has changed it: the tiles its doors, lift doors and cryo pods have set over
// the exported map, by map index (row * 128 + column). This is the station's state; a client draws it. A client
// that listens is given every tile already set, then each change as it happens.

const WIDTH = 128

/** Told of a tile set at (col, row). */
export type TileListener = (col: number, row: number, tile: number) => void

/** The tiles set as plain data, by map index. */
export interface MapTilesSnapshot {
  tiles: Record<string, number>
}

export class MapTiles {
  declare tiles: Record<string, number>
  declare listeners: TileListener[]

  constructor () {
    // Map index -> tile
    this.tiles = {}
    this.listeners = []
  }

  /** A tile set at (col, row); listeners hear of it when it changes. */
  set (col: number, row: number, tile: number): void {
    const i = row * WIDTH + col
    if (this.tiles[i] === tile) return
    this.tiles[i] = tile
    for (const fn of this.listeners) fn(col, row, tile)
  }

  /** `fn(col, row, tile)` for every tile set so far, then for each one set from now on. */
  listen (fn: TileListener): void {
    for (const [i, tile] of Object.entries(this.tiles)) fn(Number(i) % WIDTH, Math.floor(Number(i) / WIDTH), tile)
    this.listeners.push(fn)
  }

  snapshot (): MapTilesSnapshot {
    return { tiles: Object.assign({}, this.tiles) }
  }

  /** Puts the tiles back as a snapshot says; listeners hear of those that changed. */
  restore (s: MapTilesSnapshot): void {
    for (const [i, tile] of Object.entries(s.tiles)) this.set(Number(i) % WIDTH, Math.floor(Number(i) / WIDTH), tile)
  }
}
