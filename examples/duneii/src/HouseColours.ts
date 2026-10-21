// Each house's colours (Atreides blue 5-7, Harkonnen red 17-19, Ordos green 21-23, the others purple 9-11), and
// the colour tables that show a thing in them, for IndexedSurface.blit's map. Read from the original's play screen
// in the emulator (Atreides mission 1): the unit shapes are drawn with 1, 2, 3 where the house's ramp shows, and
// their greys (16, 20, 24) stay as they are; the structure tiles are drawn in Harkonnen red (17, 18, 19), and the
// tiles that show a unit in a structure (the refinery's pad, empty or with the harvester docked) in the units' 1, 2, 3
// as well (reference/refinery: the original's pad in Atreides blue where the tiles hold 1-3). Each table is made
// once, so Tenkai's IndexedSprites knows it again.

import { IndexedSurface } from '../../../index.ts'

export class HouseColours {
  /** Each house's three colours */
  declare ramps: Record<string, number[]>
  /** The colour tables by house: its units, its structure tiles, the structure tiles that show a unit */
  declare units: Record<string, number[]>
  declare structures: Record<string, number[]>
  declare unitTiles: Record<string, number[]>
  /** A sandworm's disc drawn in a darker sand */
  declare worm: number[]

  constructor () {
    this.ramps = { 0: [17, 18, 19], 1: [5, 6, 7], 2: [21, 22, 23], 3: [9, 10, 11], 4: [9, 10, 11], 5: [13, 26, 29] }
    this.units = {}
    this.structures = {}
    this.unitTiles = {}
    for (const house of Object.keys(this.ramps)) {
      const ramp = this.ramps[house]
      this.units[house] = IndexedSurface.table([1, 2, 3], ramp, HouseColours.COLOURS)
      this.structures[house] = IndexedSurface.table([17, 18, 19], ramp, HouseColours.COLOURS)
      this.unitTiles[house] = IndexedSurface.table([1, 2, 3, 17, 18, 19], [...ramp, ...ramp], HouseColours.COLOURS)
    }
    /** A sandworm's disc drawn in a darker sand */
    this.worm = IndexedSurface.table([1], [HouseColours.WORM_SAND], HouseColours.COLOURS)
  }

  static get COLOURS () { return 32 }
  static get WORM_SAND () { return 26 }

  /** The colour table for a house's units. */
  of (house: number): number[] {
    return this.units[house] || this.units[0]
  }

  // The tiles drawn in the units' colours too: the refinery's pad in each of its states
  static get UNIT_TILES () { return [326, 327, 330, 331, 332, 333, 334, 335] }

  /** The colour table for a house's structure tile (by its tile number). */
  ofStructure (house: number, tile: number): number[] {
    if (HouseColours.UNIT_TILES.includes(tile)) return this.unitTiles[house] || this.unitTiles[0]
    return this.structures[house] || this.structures[0]
  }

  /**
   * A house's own colour as the full-size radar shows it: its ramp's middle (the original's radar, a pixel a tile,
   * in the emulator: Atreides 6, Ordos 22).
   */
  colour (house: number): number {
    return (this.ramps[house] || this.ramps[0])[1]
  }
}
