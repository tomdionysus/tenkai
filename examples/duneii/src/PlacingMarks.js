// The marks over the map's things, in the map's pixels: the selected structure's outline (not while placing), the
// selected units' corners, the box being dragged round units, and while placing the structure's footprint under
// the pointer (a yellow outline where the server allows it, a white one crossed where not), kept where it was put
// while the yard's hint shows, as the original's map does.

import { MapCanvases } from './MapCanvases.js'
import { MapMarks } from './MapMarks.js'

export class PlacingMarks {
  /**
   * @param {object} options
   * @param {MapMarks} options.marks
   * @param {Interaction} options.interaction
   * @param {Selection} options.selection
   * @param {Battle} options.battle
   * @param {UnitSprites} options.unitSprites Where the selected units are drawn
   * @param {MapView} options.mapView The box's corners in the map's pixels
   * @param {IndexedTileMap} options.map The cell under the pointer
   * @param {object} options.pointer `{ mouseX, mouseY }`: the engine
   * @param {object[]} options.structures The structure table
   */
  constructor ({ marks, interaction, selection, battle, unitSprites, mapView, map, pointer, structures }) {
    this.marks = marks
    this.interaction = interaction
    this.selection = selection
    this.battle = battle
    this.unitSprites = unitSprites
    this.mapView = mapView
    this.map = map
    this.pointer = pointer
    this.structures = structures
  }

  // How far (in the panels' pixels) a press on the map must be dragged to be a box round units, not a click
  static get BOX_MIN () { return 4 }
  static get CORNER () { return 8 }

  /** Whether a box dragged out is far enough to be a box and not a click. */
  static isBox (b) {
    return !!b && (Math.abs(b.x1 - b.x0) >= PlacingMarks.BOX_MIN || Math.abs(b.y1 - b.y0) >= PlacingMarks.BOX_MIN)
  }

  draw (context) {
    const state = this.battle.state
    if (!state) return
    const T = MapCanvases.TILE
    const i = this.interaction
    const s = this.selection.structure !== null ? this.battle.structure(this.selection.structure) : null
    if (s && i.placing === null && i.held === null) {
      const [w, h] = this.structures[s.type].size
      this.marks.outline(context, (s.tile & 63) * T, (s.tile >> 6) * T, w * T, h * T, MapMarks.WHITE)
    }
    for (const id of this.selection.units) {
      const e = this.unitSprites.entity(id)
      if (e) this.marks.corners(context, e.x - PlacingMarks.CORNER, e.y - PlacingMarks.CORNER)
    }
    const b = i.box
    if (PlacingMarks.isBox(b)) {
      const a = this.mapView.toMap(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1))
      const z = this.mapView.toMap(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1))
      this.marks.outline(context, Math.round(a.x), Math.round(a.y), Math.round(z.x - a.x) + 1, Math.round(z.y - a.y) + 1, MapMarks.WHITE)
    }
    this.drawPlacing(context)
  }

  /** While placing, the structure's footprint under the pointer (and under the yard's hint, where it was put). */
  drawPlacing (context) {
    const T = MapCanvases.TILE
    const i = this.interaction
    if (i.held !== null && i.placedAt) {
      const { cell, size } = i.placedAt
      return this.marks.footprint(context, cell.x * T, cell.y * T, size[0], size[1], true)
    }
    if (i.placing === null) return
    const yard = this.battle.structure(i.placing)
    if (!yard || !yard.linked || yard.state !== 2) {
      i.stopPlacing()
      return
    }
    const cell = this.map.cellAt(this.pointer.mouseX, this.pointer.mouseY)
    if (!cell) return
    const [w, h] = this.structures[yard.linked.type].size
    this.marks.footprint(context, cell.x * T, cell.y * T, w, h, (yard.places || []).includes((cell.y << 6) | cell.x))
  }
}
