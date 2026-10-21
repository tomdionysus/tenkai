// The structures on the map: one entity each (kept by a Tenkai Roster), in step with the state: its tiles in the
// state its animation shows (the server runs the original's lists and sends the tile set; a turret by its facing),
// in the house's colours (HouseColours: the structure tiles' red, and the units' colours on the tiles that show a
// unit), put at its top-left tile.

import { Entity, Roster } from '../../../../index.js'
import { MapCanvases } from './MapCanvases.js'

export class StructureSprites {
  /**
   * @param {object} options
   * @param {object[]} options.structures The structure table
   * @param {number[]} options.iconMap ICON.MAP's words
   * @param {MapCanvases} options.canvases
   * @param {HouseColours} options.colours
   * @param {Scene} options.scene Where the entities go (the map's things)
   * @param {UnitFacings} options.facings A turret's eight facings
   */
  constructor ({ structures, iconMap, canvases, colours, scene, facings }) {
    this.structures = structures
    this.iconMap = iconMap
    this.facings = facings
    this.canvases = canvases
    this.colours = colours
    this.roster = new Roster({ scene, name: 'structure', make: () => new Entity({ z: StructureSprites.Z }) })
  }

  static get STANDING () { return 2 }
  static get TURRETS () { return [15, 16] }
  static get WALL () { return 14 }
  static get Z () { return 0 }

  /** The tile numbers of a structure in a state, row by row. */
  tilesOf (type, state) {
    const info = this.structures[type]
    const iconMap = this.iconMap
    const n = info.size[0] * info.size[1]
    const first = iconMap[info.iconGroup]
    // ICON.MAP starts with each group's start (its first word, the count of groups): the last group (the outpost's)
    // runs to the end of the table
    const end = info.iconGroup + 1 < iconMap[0] ? iconMap[info.iconGroup + 1] : iconMap.length
    const states = Math.max(1, Math.floor((end - first) / n))
    const s = Math.min(state, states - 1)
    const out = []
    for (let i = 0; i < n; i++) out.push(iconMap[first + s * n + i] & 0x1ff)
    return out
  }

  /** The structures' entities brought up to date with the state. */
  update (state) {
    const structures = state.structures || {}
    const shown = Object.keys(structures).filter((id) => this.structures[structures[id].type])
    this.roster.update(shown.map((id) => [id, structures[id]]), (e, s) => {
      // A turret's tile sets are its eight facings after the standing one
      const turret = StructureSprites.TURRETS.includes(s.type)
      // A wall shows the piece that joins it to its neighbours (the server's WallPieces)
      const phase = turret ? StructureSprites.STANDING + this.facings.turret.direction(s.facing) : s.type === StructureSprites.WALL && s.piece !== undefined ? s.piece : (s.frame ?? StructureSprites.STANDING)
      const [w, h] = this.structures[s.type].size
      e.sheet = this.canvases.structure(s.type + ':' + phase + ':' + s.house, this.tilesOf(s.type, phase), w, h, (n) => this.colours.ofStructure(s.house, n))
      e.tile = [0, 0]
      e.x = (s.tile & 63) * MapCanvases.TILE
      e.y = (s.tile >> 6) * MapCanvases.TILE
    })
  }
}
