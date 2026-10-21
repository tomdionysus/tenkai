// The map's scenes brought up to date with the state each frame: the ground and shroud (MapView), the structures,
// the units where they are between the server's ticks (Trails, by how far the client is into the next tick), the
// bullets in flight likewise, and the explosions. Shown in a battle, hidden between them.

import { Trails } from '../../../index.ts'
import type { Battle } from './Battle.ts'
import type { Explosions } from './Explosions.ts'
import type { MapView } from './MapView.ts'
import type { StructureSprites } from './StructureSprites.ts'
import type { UnitSprites } from './UnitSprites.ts'
import type { Position } from '../common/types.ts'

/** The options of a {@link MapStage}. */
export interface MapStageOptions {
  mapView: MapView
  structureSprites: StructureSprites
  unitSprites: UnitSprites
  explosions: Explosions
  battle: Battle
}

export class MapStage {
  declare mapView: MapView
  declare structureSprites: StructureSprites
  declare unitSprites: UnitSprites
  declare explosions: Explosions
  declare battle: Battle
  declare trails: Trails

  /**
   * @param options
   * @param options.mapView
   * @param options.structureSprites
   * @param options.unitSprites
   * @param options.explosions
   * @param options.battle The state, and how far into the next tick
   */
  constructor ({ mapView, structureSprites, unitSprites, explosions, battle }: MapStageOptions) {
    this.mapView = mapView
    this.structureSprites = structureSprites
    this.unitSprites = unitSprites
    this.explosions = explosions
    this.battle = battle
    this.trails = new Trails()
    this.mapView.show(false)
  }

  /** A new battle: nothing of the last one left. */
  clear (): void {
    this.trails.clear()
    this.explosions.clear()
  }

  /** The server's tick: where the units and bullets are now, for drawing between ticks. */
  tick (): void {
    // Ticked only in a battle: the state is there
    const state = this.battle.state!
    // A unit inside a structure has no trail, so one put out on a tile beside it shows there at once (as the
    // original's does), not sliding over whatever stands between
    const units = this.battle.units
    const out = Object.keys(units).filter((id) => !units[id].inside)
    const bullets = (state.bullets && state.bullets.flying) || []
    this.trails.tick(out.map((id): [string, Position] => [id, { x: units[id].x, y: units[id].y }]).concat(bullets.map((b): [string, Position] => ['b' + b.id, { x: b.x, y: b.y }])))
  }

  /** One GUI tick: the explosions and the units' blinks move on. */
  step (): void {
    this.explosions.tick()
    this.unitSprites.tick()
  }

  show (visible: boolean): void {
    this.mapView.show(visible)
  }

  /** The scenes brought up to date for a frame, for the player's house. */
  update (house: number): void {
    // Drawn only in a battle: the state is there
    const state = this.battle.state!
    this.mapView.update(state, house)
    this.structureSprites.update(state)
    const where: Record<string, Position> = {}
    const a = this.battle.fraction()
    const units = state.units || {}
    for (const id of Object.keys(units)) where[id] = this.trails.between(id, units[id], a)
    this.unitSprites.update(state, where)
    const bullets = ((state.bullets && state.bullets.flying) || []).map((b) => Object.assign({}, b, this.trails.between('b' + b.id, b, a)))
    this.explosions.show(bullets)
  }
}
