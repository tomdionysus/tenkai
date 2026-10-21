// The map's ground: each tile's picture (a tile number of ICON.ICN) and its kind of ground (sand, rock, dunes,
// mountain, spice, thick spice, ...), and which tiles each house has seen. An agent of the battle: it changes when
// spice is harvested or ground is built on, and it is sent with the rest of the state.

import { MapGrid } from './MapGrid.js'

export class Landscape {
  /**
   * @param {object} options
   * @param {number[]} options.ground Each tile's picture, 4096 of them
   * @param {number[]} options.kinds Each tile's kind of ground (the landscape table's numbers)
   * @param {object} options.kindsTable The landscape table (landscape.json): what each kind allows
   * @param {LandscapeTypes} options.types The original's kind of each picture (partial rock and the rest)
   */
  constructor ({ ground, kinds, kindsTable, types = null }) {
    this.types = types
    this.ground = Array.from(ground)
    this.kinds = Array.from(kinds)
    this.table = kindsTable
    /** Each tile's owner (a house number, -1 none): whose concrete or wall it is */
    this.owners = new Array(4096).fill(-1)
    /** Per house number: 64 rows of 64 characters, '1' where the house has seen the tile. */
    this.seen = {}
    /** Pictures over the ground (the original's overlay tiles: what is left of the dead), by tile */
    this.overlays = {}
  }

  tick () {}

  /** The kind of ground at a tile: the plain kinds the map generator lays out (sand, rock, spice ...). */
  kind (tile) {
    return this.kinds[tile]
  }

  /**
   * The ground's kind as the original reads it from the tile's picture (Map_GetLandscapeType): its edges partial
   * rock, mostly rock, partial dunes or partial mountain, with their own speeds and building rules.
   */
  type (tile) {
    return this.types ? this.types.of(this.ground[tile], this.kinds[tile]) : this.kinds[tile]
  }

  /** Whether a house has seen a tile. */
  hasSeen (house, tile) {
    if (!(tile >= 0 && tile < 4096)) return false
    const rows = this.seen[house]
    return !!rows && rows[MapGrid.y(tile)][MapGrid.x(tile)] === '1'
  }

  /**
   * A house sees the tiles within `radius` of a tile (a unit's or structure's sight). A sight of 0 (a carryall's, a
   * frigate's) uncovers nothing, not even its own tile (OpenDUNE's Unit_RemoveFog).
   */
  reveal (house, tile, radius) {
    if (!radius) return
    let rows = this.seen[house]
    if (!rows) rows = this.seen[house] = new Array(64).fill('0'.repeat(64))
    const cx = MapGrid.x(tile)
    const cy = MapGrid.y(tile)
    for (let y = Math.max(0, cy - radius); y <= Math.min(63, cy + radius); y++) {
      let row = rows[y]
      let changed = false
      const chars = row.split('')
      for (let x = Math.max(0, cx - radius); x <= Math.min(63, cx + radius); x++) {
        if (chars[x] === '1') continue
        if (MapGrid.sightDistance(tile, MapGrid.pack(x, y)) > radius) continue
        chars[x] = '1'
        changed = true
      }
      if (changed) {
        row = chars.join('')
        rows[y] = row
      }
    }
  }

  /** Changes a tile's kind and picture (spice harvested, concrete laid), and its owner when given. */
  change (tile, kind, picture, owner) {
    this.kinds[tile] = kind
    this.ground[tile] = picture
    if (owner !== undefined) this.owners[tile] = owner
  }

  /** A picture over a tile's ground (null takes it off). */
  overlay (tile, picture) {
    if (picture === null) delete this.overlays[tile]
    else this.overlays[tile] = picture
  }

  /** Whether a tile is sand of some kind (the landscape table's isSand). */
  isSand (tile) {
    const k = this.table[this.kinds[tile]]
    return !!k && !!k.isSand
  }

  /** Whose concrete or wall a tile is (-1 none). */
  owner (tile) {
    return this.owners[tile]
  }

  snapshot () {
    return { ground: this.ground.slice(), kinds: this.kinds.slice(), owners: this.owners.slice(), seen: JSON.parse(JSON.stringify(this.seen)), overlays: Object.assign({}, this.overlays) }
  }

  restore (s) {
    this.ground = s.ground.slice()
    this.kinds = s.kinds.slice()
    if (s.owners) this.owners = s.owners.slice()
    this.seen = JSON.parse(JSON.stringify(s.seen))
    this.overlays = Object.assign({}, s.overlays || {})
  }
}
