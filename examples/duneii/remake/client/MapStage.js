// The map's scenes brought up to date with the state each frame: the ground and shroud (MapView), the structures,
// the units where they are between the server's ticks (Trails, by how far the client is into the next tick), the
// bullets in flight likewise, and the explosions. Shown in a battle, hidden between them.

import { Trails } from '../../../../index.js'

export class MapStage {
  /**
   * @param {object} options
   * @param {MapView} options.mapView
   * @param {StructureSprites} options.structureSprites
   * @param {UnitSprites} options.unitSprites
   * @param {Explosions} options.explosions
   * @param {Battle} options.battle The state, and how far into the next tick
   */
  constructor ({ mapView, structureSprites, unitSprites, explosions, battle }) {
    this.mapView = mapView
    this.structureSprites = structureSprites
    this.unitSprites = unitSprites
    this.explosions = explosions
    this.battle = battle
    this.trails = new Trails()
    this.mapView.show(false)
  }

  /** A new battle: nothing of the last one left. */
  clear () {
    this.trails.clear()
    this.explosions.clear()
  }

  /** The server's tick: where the units and bullets are now, for drawing between ticks. */
  tick () {
    const state = this.battle.state
    // A unit inside a structure has no trail, so one put out on a tile beside it shows there at once (as the
    // original's does), not sliding over whatever stands between
    const units = this.battle.units
    const out = Object.keys(units).filter((id) => !units[id].inside)
    const bullets = (state.bullets && state.bullets.flying) || []
    this.trails.tick(out.map((id) => [id, { x: units[id].x, y: units[id].y }]).concat(bullets.map((b) => ['b' + b.id, { x: b.x, y: b.y }])))
  }

  /** One GUI tick: the explosions and the units' blinks move on. */
  step () {
    this.explosions.tick()
    this.unitSprites.tick()
  }

  show (visible) {
    this.mapView.show(visible)
  }

  /** The scenes brought up to date for a frame, for the player's house. */
  update (house) {
    const state = this.battle.state
    this.mapView.update(state, house)
    this.structureSprites.update(state)
    const where = {}
    const a = this.battle.fraction()
    for (const id of Object.keys(state.units || {})) where[id] = this.trails.between(id, state.units[id], a)
    this.unitSprites.update(state, where)
    const bullets = ((state.bullets && state.bullets.flying) || []).map((b) => Object.assign({}, b, this.trails.between('b' + b.id, b, a)))
    this.explosions.show(bullets)
  }
}
