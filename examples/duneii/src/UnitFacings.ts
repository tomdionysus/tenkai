// How the original's pictures are chosen by facing (Tenkai Facings): a vehicle has five pictures from north round
// to south, mirrored for the west side (and a turret the same way); rockets sixteen facings mirrored; infantry
// three facings (north, side, south) of three walking frames; a structure's turret eight pictures, not mirrored.
// One of each, given to the units' looks, the explosions and the structures.

import { Facings } from '../../../index.ts'

export class UnitFacings {
  declare vehicle: Facings
  declare rocket: Facings
  declare infantry: Facings
  declare turret: Facings

  constructor () {
    this.vehicle = new Facings({ directions: 8, mirror: true })
    this.rocket = new Facings({ directions: 16, mirror: true })
    this.infantry = new Facings({ directions: 8, mirror: true, pictures: [0, 1, 1, 1, 2], frames: 3 })
    this.turret = new Facings({ directions: 8 })
  }
}
