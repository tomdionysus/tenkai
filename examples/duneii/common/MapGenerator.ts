// The original's landscape generator: a scenario's Seed becomes the 64x64 map's ground tiles. Steps, as the
// original runs them (all arithmetic on unsigned 16-bit values):
//   1. 272 random heights (0-10) on a 16-wide grid, then random bumps and pits around random cells;
//   2. every fourth tile gets a grid height; the tiles between are averages of pairs of tiles, by a table of
//      offsets whose two halves alternate cell by cell;
//   3. each tile becomes the average of itself and its 8 neighbours;
//   4. random thresholds turn heights into landscape: sand (0), dunes (2), rock (4) or mountain (6);
//   5. each tile looks at its 4 neighbours to pick its edge piece, an index into the icon map's landscape group;
//   6. plain sand gets one of three random variants.
// Spice is not made here: the scenario places it afterwards.
import { GroundTiles } from './GroundTiles.ts'
import type { Random } from './Random.ts'

/** A generated map: each tile's picture, and its kind of ground (0, 2, 4 or 6). */
export interface GeneratedMap {
  ground: Uint16Array
  landscape: Uint8Array
}

export class MapGenerator {
  declare iconMap: number[]
  declare random: Random
  declare tiles: GroundTiles

  // iconMap: ICON.MAP's words (group offsets, then tile numbers); random: a Random
  constructor ({ iconMap, random }: { iconMap: number[], random: Random }) {
    this.iconMap = iconMap
    this.random = random
    this.tiles = new GroundTiles({ iconMap })
  }

  static get SIZE () { return 64 }

  // The bump pattern around a grid cell (offsets into the 16-wide grid)
  static get AROUND (): number[] {
    return [0, -1, 1, -16, 16, -17, 17, -15, 15, -2, 2, -32, 32, -4, 4, -64, 64, -30, 30, -34, 34]
  }

  // Pairs of tiles (x1, y1, x2, y2) whose average fills the tile between them; two halves of 21
  static get BETWEEN (): number[][] {
    return [
      [0, 0, 4, 0], [4, 0, 4, 4], [0, 0, 0, 4], [0, 4, 4, 4], [0, 0, 0, 2], [0, 2, 0, 4], [0, 0, 2, 0],
      [2, 0, 4, 0], [4, 0, 4, 2], [4, 2, 4, 4], [0, 4, 2, 4], [2, 4, 4, 4], [0, 0, 4, 4], [2, 0, 2, 2],
      [0, 0, 2, 2], [4, 0, 2, 2], [0, 2, 2, 2], [2, 2, 4, 2], [2, 2, 0, 4], [2, 2, 4, 4], [2, 2, 2, 4],
      [0, 0, 4, 0], [4, 0, 4, 4], [0, 0, 0, 4], [0, 4, 4, 4], [0, 0, 0, 2], [0, 2, 0, 4], [0, 0, 2, 0],
      [2, 0, 4, 0], [4, 0, 4, 2], [4, 2, 4, 4], [0, 4, 2, 4], [2, 4, 4, 4], [4, 0, 0, 4], [2, 0, 2, 2],
      [0, 0, 2, 2], [4, 0, 2, 2], [0, 2, 2, 2], [2, 2, 4, 2], [2, 2, 0, 4], [2, 2, 4, 4], [2, 2, 2, 4]
    ]
  }

  static get SAND () { return GroundTiles.SAND }
  static get DUNES () { return GroundTiles.DUNES }
  static get ROCK () { return GroundTiles.ROCK }
  static get MOUNTAIN () { return GroundTiles.MOUNTAIN }
  static get SAND_TILE () { return GroundTiles.SAND_TILE }
  static get SAND_VARIANT_LAST () { return GroundTiles.SAND_VARIANT_LAST }

  // { ground: tile numbers, landscape: 0/2/4/6 per tile } for a seed
  generate (seed: number): GeneratedMap {
    const rnd = this.random
    rnd.seed(seed)
    const N = MapGenerator.SIZE
    const map = new Uint16Array(N * N)
    const at = (i: number) => (i < N * N ? map[i] : 0)          // past the map the original reads a cleared pool
    const pack = (x: number, y: number) => ((x & 0x3f) + (y << 6)) & 0xffff

    // 1. The grid
    const grid = new Uint8Array(273)
    for (let i = 0; i < 272; i++) {
      grid[i] = Math.min(rnd.next() & 0xf, 0xa)
    }
    const clamp = (v: number) =>
      (v < 0 ? 0 : v > 272 ? 272 : v)
    for (let n = rnd.next() & 0xf; n >= 0; n--) {
      const base = rnd.next()
      for (const off of MapGenerator.AROUND) {
        const i = clamp(base + off)
        grid[i] = (grid[i] + (rnd.next() & 0xf)) & 0xf
      }
    }
    for (let n = rnd.next() & 0x3; n >= 0; n--) {
      const base = rnd.next()
      for (const off of MapGenerator.AROUND) {
        const i = clamp(base + off)
        grid[i] = rnd.next() & 0x3
      }
    }

    // 2. Grid heights every fourth tile, averages between
    let k = 0
    for (let y = 0; y < N; y += 4) {
      for (let x = 0; x < N; x += 4) map[(y << 6) + x] = grid[k++]
    }
    let half = 0
    const between = MapGenerator.BETWEEN
    for (let y = 0; y < N; y += 4) {
      for (let x = 0; x < N; x += 4) {
        half = half === 0 ? 1 : 0
        const first = half * 21
        for (let e = first; e < first + 21; e++) {
          const [x1, y1, x2, y2] = between[e]
          const packed = ((((y + y1) << 6) + x + x1 + ((y + y2) << 6) + x + x2) & 0xffff) >> 1
          if (packed & 0xf000) continue
          const a = at(pack(x + x1, y + y1))
          const b = at(pack(x + x2, y + y2))
          map[packed] = ((a + b + 1) & 0xffff) >> 1
        }
      }
    }

    // 3. Smoothing over 3x3
    let current = new Uint16Array(N)
    let previous = new Uint16Array(N)
    for (let y = 0; y < N; y++) {
      const t = previous; previous = current; current = t
      for (let x = 0; x < N; x++) current[x] = map[(y << 6) + x]
      for (let x = 0; x < N; x++) {
        const i = (y << 6) + x
        const c = current[x]
        let upLeft = previous[x - 1]; let up = previous[x]; let upRight = previous[x + 1]
        let left = current[x - 1]; let right = current[x + 1]
        let downLeft = at(i + 63); let down = at(i + 64); let downRight = at(i + 65)
        if (y === 0) { up = c; upRight = c; upLeft = c }
        if (x === 0) { upLeft = c; left = c; downLeft = c }
        if (y === N - 1) { downRight = c; down = c; downLeft = c }
        if (x === N - 1) { upRight = c; right = c; downRight = c }
        const sum = (upLeft + up + upRight + left + c + right + downLeft + down + downRight) & 0xffff
        map[i] = Math.floor(sum / 9)
      }
    }

    // 4. Thresholds
    const high = Math.min(Math.max(rnd.next() & 0xf, 8), 12)
    let low = ((rnd.next() & 0x3) - 1) & 0xffff
    if (high - 3 < low) low = high - 3
    for (let i = 0; i < N * N; i++) {
      const v = map[i]
      map[i] = v > high + 4 ? MapGenerator.MOUNTAIN : v >= high ? MapGenerator.ROCK : v <= low ? MapGenerator.DUNES : MapGenerator.SAND
    }
    const landscape = Uint8Array.from(map)

    // 5. Edge pieces
    current = new Uint16Array(N)
    previous = new Uint16Array(N)
    for (let y = 0; y < N; y++) {
      const t = previous; previous = current; current = t
      for (let x = 0; x < N; x++) current[x] = map[(y << 6) + x]
      for (let x = 0; x < N; x++) {
        const i = (y << 6) + x
        const c = current[x]
        let up = previous[x]; let right = current[x + 1]; let down = at(i + 64); let left = current[x - 1]
        if (x === 0) left = c
        if (y === 0) up = c
        if (x === N - 1) right = c
        if (y === N - 1) down = c
        map[i] = this.tiles.piece(c, up, right, down, left)
      }
    }

    // 6. Tiles, and the sand variants
    const ground = new Uint16Array(N * N)
    for (let i = 0; i < N * N; i++) {
      let tile = this.tiles.tileOf(map[i])
      if (tile === MapGenerator.SAND_TILE) {
        tile += rnd.next() & 3
        if (tile > MapGenerator.SAND_VARIANT_LAST) tile = MapGenerator.SAND_TILE
      }
      ground[i] = tile
    }
    return { ground, landscape }
  }
}
