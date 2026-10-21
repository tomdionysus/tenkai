// The spice on the ground: laid by the scenario (its Field and Bloom lists) and taken up by harvesters. Thick
// spice thins to spice and spice to sand as it is harvested, and the tiles around change their edge pieces to
// match. A tile holds no amount: each time spice is taken from it, it goes down a step (OpenDUNE's
// Map_ChangeSpiceAmount), which the harvester's Harvest does one time in 32.

import { MapGrid } from './MapGrid.ts'
import { GroundTiles } from './GroundTiles.ts'

import type { Battle } from './Battle.ts'
import type { Landscape } from './Landscape.ts'
import type { Random } from './Random.ts'
import type { Box } from './types.ts'

export class Spice {
  declare tiles: GroundTiles
  declare random: Random

  /**
   * @param options
   * @param options.tiles
   * @param options.random The battle's random generator (laying a field uses it, as the original)
   */
  constructor ({ tiles, random }: { tiles: GroundTiles, random: Random }) {
    this.tiles = tiles
    this.random = random
  }

  /** Spice thickened by one step on a tile: sand to spice, spice to thick spice (only on sand). */
  thicken (land: Landscape, tile: number): void {
    const k = land.kind(tile)
    if (k === GroundTiles.SAND) this.set(land, tile, GroundTiles.SPICE)
    else if (k === GroundTiles.SPICE) this.set(land, tile, GroundTiles.THICK_SPICE)
  }

  /** A field of spice: the tiles within `radius` of a tile, thick at the middle (the scenario's Field). */
  field (land: Landscape, centre: number, radius = 5): void {
    const cx = MapGrid.x(centre)
    const cy = MapGrid.y(centre)
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (!MapGrid.inside(x, y)) continue
        const t = MapGrid.pack(x, y)
        const d = MapGrid.distance(centre, t)
        if (d > radius) continue
        if (d === radius && (this.random.next() & 1) === 0) continue
        if (land.kind(t) === GroundTiles.SPICE) continue
        this.thicken(land, t)
      }
    }
    this.thicken(land, centre)
  }

  /** A spice bloom laid on a tile (the scenario's Bloom): the bloom's picture, waiting to burst. */
  bloom (land: Landscape, tile: number): void {
    const m = this.tiles.iconMap
    land.change(tile, GroundTiles.BLOOM, m[m[GroundTiles.BLOOM_GROUP]] & 0x1ff)
  }

  /**
   * A bloom burst (OpenDUNE's Map_Bloom_ExplodeSpice): the tile sand again and spice five tiles round it; whether
   * there was one.
   */
  burst (land: Landscape, tile: number): boolean {
    if (land.kind(tile) !== GroundTiles.BLOOM) return false
    this.set(land, tile, GroundTiles.SAND)
    this.field(land, tile, Spice.BLOOM_RADIUS)
    return true
  }

  static get BLOOM_RADIUS () { return 5 }

  set (land: Landscape, tile: number, kind: number): void {
    land.kinds[tile] = kind
    this.retile(land, tile)
  }

  /** A tile and its four neighbours get the right edge pieces. */
  retile (land: Landscape, tile: number): void {
    const x = MapGrid.x(tile)
    const y = MapGrid.y(tile)
    for (const [dx, dy] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]) {
      if (!MapGrid.inside(x + dx, y + dy)) continue
      const t = MapGrid.pack(x + dx, y + dy)
      const k = land.kinds[t]
      if (k !== GroundTiles.SAND && k !== GroundTiles.SPICE && k !== GroundTiles.THICK_SPICE && k !== GroundTiles.DUNES) continue
      land.ground[t] = this.tiles.tileAt(land.kinds, t, land.ground[t])
    }
  }

  /** Whether a tile has spice. */
  has (land: Landscape, tile: number): boolean {
    const k = land.kind(tile)
    return k === GroundTiles.SPICE || k === GroundTiles.THICK_SPICE
  }

  /** Spice taken from a tile: thick spice thins to spice, spice to sand; whether there was any. */
  take (land: Landscape, tile: number): boolean {
    const k = land.kind(tile)
    if (k !== GroundTiles.SPICE && k !== GroundTiles.THICK_SPICE) return false
    this.set(land, tile, k === GroundTiles.THICK_SPICE ? GroundTiles.SPICE : GroundTiles.SAND)
    return true
  }

  /** The nearest tile with spice within a radius of a tile and in the playable area (`limits`, optional), or -1. */
  nearest (land: Landscape, from: number, radius = 12, limits: Box | null = null): number {
    const fx = MapGrid.x(from)
    const fy = MapGrid.y(from)
    let best = -1
    let bestD = radius + 1
    for (let y = Math.max(0, fy - radius); y <= Math.min(63, fy + radius); y++) {
      for (let x = Math.max(0, fx - radius); x <= Math.min(63, fx + radius); x++) {
        const t = MapGrid.pack(x, y)
        const k = land.kinds[t]
        if (k !== GroundTiles.SPICE && k !== GroundTiles.THICK_SPICE) continue
        if (!MapGrid.playable(t, limits)) continue
        const d = MapGrid.distance(from, t)
        if (d < bestD) {
          bestD = d
          best = t
        }
      }
    }
    return best
  }

  /**
   * Spice for a harvester (OpenDUNE's Map_SearchSpice): within a radius of a tile, in the playable area, on tiles free
   * of units and structures, the nearest thick spice when one lies within 4 tiles and inside the radius, else the
   * nearest spice; 0 when there is none.
   */
  search (battle: Battle, packed: number, radius: number): number {
    const l = battle.view && battle.view.limits
    const minX = l ? l.x : 0
    const minY = l ? l.y : 0
    const maxX = l ? l.x + l.width - 1 : 63
    const maxY = l ? l.y + l.height - 1 : 63
    const px = packed & 63
    const py = (packed >> 6) & 63
    let r1 = radius + 1
    let r2 = radius + 1
    let p1 = packed
    let p2 = packed
    let found = false
    for (let y = Math.max(py - radius, minY); y <= Math.min(py + radius, maxY); y++) {
      for (let x = Math.max(px - radius, minX); x <= Math.min(px + radius, maxX); x++) {
        const t = MapGrid.pack(x, y)
        if (battle.structures.at(t)) continue
        if (battle.units.at(t)) continue
        const k = battle.landscape.kind(t)
        const d = MapGrid.distance(t, packed)
        if (k === GroundTiles.THICK_SPICE && d < 4) {
          found = true
          if (d <= r2) {
            r2 = d
            p2 = t
          }
        }
        if (k === GroundTiles.SPICE) {
          found = true
          if (d <= r1) {
            r1 = d
            p1 = t
          }
        }
      }
    }
    if (!found) return 0
    return r2 <= radius ? p2 : p1
  }

  tick (): void {}

  snapshot (): Record<string, never> {
    return {}
  }

  restore (snapshot?: unknown): void {}

}
